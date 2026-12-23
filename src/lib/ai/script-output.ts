import { z } from "zod";
import { UserError } from "@/lib/errors";
import { sanitizeOutput } from "./guardrails";
import type { ScriptOption } from "./types";

const MAX_SECTION_CHARS = 10_000;
const text = (max: number) => z.string().transform((value) => sanitizeOutput(value, max).trim());

const scriptOptionsSchema = z
  .array(
    z.object({
      key: text(10).pipe(z.string().min(1)),
      label: text(100).pipe(z.string().min(1)),
      recommended: z.boolean().catch(false),
      rationale: text(1000).optional().catch(undefined),
      sections: z
        .array(
          z.object({
            id: text(40).pipe(z.string().min(1)),
            label: text(100).pipe(z.string().min(1)),
            text: text(MAX_SECTION_CHARS).pipe(z.string().min(1)),
          }),
        )
        .min(1)
        .max(10),
    }),
  )
  .min(1)
  .max(5);

/** Checks the model's script reply before it is saved or shown: it is untrusted and sometimes malformed. */
export function parseScriptOptions(reply: string): ScriptOption[] {
  // Some models wrap the JSON in a code fence or a sentence despite being told not to.
  const start = reply.indexOf("[");
  const end = reply.lastIndexOf("]");
  try {
    return scriptOptionsSchema.parse(JSON.parse(reply.slice(start, end + 1)));
  } catch {
    throw new UserError("The AI's script came back unreadable, so you weren't charged. Try again.");
  }
}
