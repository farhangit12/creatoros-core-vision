import { createServerFn } from "@tanstack/react-start";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  aiConversations,
  aiGenerations,
  aiMemory,
  aiMessages,
  documentChunk,
  files,
  plannerItems,
  projects,
} from "@/db/schema";
import { STUDIO_OF } from "@/lib/library";
import { allowedSlips, closestWord, searchWords } from "@/lib/search-words";
import { requireUserId } from "@/lib/server/require-user";

export type FoundKind =
  "chat" | "script" | "image" | "thumbnail" | "project" | "file" | "planner" | "memory";
export type Found = { kind: FoundKind; id: string; title: string; snippet: string };

const MAX_RESULTS = 8;
// Guessing at a typo reads only the newest texts of each kind, so it stays quick however much a person has saved.
const TYPO_ROWS = 200;
const TYPO_WORDS = 1000;

/**
 * Everything of this person that can be searched, as rows of (kind, id, title, body, at). Every part filters by
 * userId itself. There is no search index: measured with 5,000 long messages, reading one person's rows took about
 * 0.2 s, and an index would need nearly as much of the free storage as the text.
 */
function ownText(userId: string): SQL {
  const operations = Object.values(STUDIO_OF).flatMap((s) => [...s.operations]);
  return sql`
    select 'chat' as kind, c."id", coalesce(c."title", 'Untitled chat') as title, m."content" as body,
      coalesce(m."createdAt", c."updatedAt") as at
    from ${aiConversations} c
    left join ${aiMessages} m on m."conversationId" = c."id" and m."userId" = ${userId}
    where c."userId" = ${userId} and c."feature" = 'chat'
    union all
    select split_part(g."operation", '.', 1), g."id",
      coalesce(nullif(g."input"->>'topic', ''), nullif(g."input"->>'prompt', ''), 'Untitled'),
      (select string_agg(t #>> '{}', ' ') from jsonb_path_query(g."output", '$[*].sections[*].text') t),
      g."createdAt"
    from ${aiGenerations} g
    where g."userId" = ${userId} and g."status" = 'completed'
      and g."operation" in (${sql.join(
        operations.map((o) => sql`${o}`),
        sql`, `,
      )})
    union all
    select 'project', p."id", p."name", concat_ws(' ', p."description", array_to_string(p."tags", ' ')), p."updatedAt"
    from ${projects} p where p."userId" = ${userId}
    union all
    select 'file', f."id", f."name", d."content", f."createdAt"
    from ${files} f
    left join ${documentChunk} d on d."fileId" = f."id" and d."userId" = ${userId}
    where f."userId" = ${userId}
    union all
    select 'planner', i."id", i."title", null, i."scheduledAt"
    from ${plannerItems} i where i."userId" = ${userId}
    union all
    select 'memory', n."id", left(n."content", 80), n."content", n."createdAt"
    from ${aiMemory} n where n."userId" = ${userId} and n."deletedAt" is null`;
}

/** Rows that contain every word, in the title or the text. The more words in the title, the higher. */
async function find(userId: string, words: string[]): Promise<Found[]> {
  const has = (column: SQL, word: string) =>
    sql`${column} ilike ${`%${word.replace(/[\\%_]/g, "\\$&")}%`}`;
  const title = sql`title`;
  const body = sql`coalesce(body, '')`;
  const inTitle = sql.join(
    words.map((w) => sql`(${has(title, w)})::int`),
    sql` + `,
  );
  const everyWord = sql.join(
    words.map((w) => sql`(${has(title, w)} or ${has(body, w)})`),
    sql` and `,
  );
  const spot = sql`strpos(lower(${body}), ${words[0]!})`;
  const { rows } = await db.execute<Found>(sql`
    select kind, id, title, snippet from (
      select distinct on (kind, id) kind, id, left(title, 120) as title, at, ${inTitle} as score,
        substr(${body}, greatest(${spot} - 40, 1), 140) as snippet
      from (${ownText(userId)}) as own
      where ${everyWord}
      order by kind, id, (${spot} > 0) desc, at desc
    ) as hits
    order by score desc, at desc
    limit ${MAX_RESULTS}`);
  return rows.map(({ kind, id, title: name, snippet }) => ({
    kind,
    id,
    title: name,
    // Chat answers are written in Markdown.
    snippet: snippet
      .replace(/[*#`_>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  }));
}

/** The same words with typing slips put right, from the words this person has used. Null: no better guess. */
async function correct(userId: string, words: string[]): Promise<string[] | null> {
  const doubtful = words.filter((w) => allowedSlips(w) > 0);
  if (doubtful.length === 0) return null;
  // Slips on the first letter are rare, and asking for the same one keeps this list short.
  const near = sql.join(
    doubtful.map(
      (w) =>
        sql`(left(word, 1) = ${[...w][0]!} and length(word) between ${w.length - 2} and ${w.length + 2})`,
    ),
    sql` or `,
  );
  const { rows } = await db.execute<{ word: string }>(sql`
    select word from (
      select unnest(regexp_split_to_array(lower(concat_ws(' ', title, left(body, 8000))), '[^[:alnum:]]+')) as word
      from (
        select title, body, row_number() over (partition by kind order by at desc) as nth
        from (${ownText(userId)}) as own
      ) as newest
      where nth <= ${TYPO_ROWS}
    ) as used
    where ${near}
    group by word order by count(*) desc limit ${TYPO_WORDS}`);
  const used = rows.map((r) => r.word);
  const fixed = words.map((w) => (allowedSlips(w) > 0 ? closestWord(w, used) : w));
  if (fixed.some((w) => w === null) || fixed.every((w, i) => w === words[i])) return null;
  return fixed as string[];
}

export async function searchOwnWork(userId: string, query: string): Promise<Found[]> {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const found = await find(userId, words);
  if (found.length > 0) return found;
  const corrected = await correct(userId, words);
  return corrected ? find(userId, corrected) : [];
}

const searchSchema = z.object({ query: z.string().trim().min(2).max(300) }).strict();

/** POST, so that what people search for stays out of addresses and access logs. */
export const searchMyWork = createServerFn({ method: "POST" })
  .validator((input: { query: string }) => searchSchema.parse(input))
  .handler(async ({ data }) => searchOwnWork(await requireUserId(), data.query));
