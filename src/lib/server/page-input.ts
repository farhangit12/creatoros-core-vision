import { z } from "zod";

// Apart from list-limit.ts, which the browser loads too: this would bring zod with it.

/** Where a page starts. */
export const offsetSchema = z.number().int().min(0).max(100_000).default(0);

const pageSchema = z.object({ offset: offsetSchema }).strict();

export type PageInput = z.input<typeof pageSchema> | undefined;
export const parsePage = (input: PageInput) => pageSchema.parse(input ?? {});
