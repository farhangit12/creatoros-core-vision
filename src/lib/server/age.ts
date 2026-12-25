import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { checkAge } from "@/lib/age";
import { readAgeAnswer, saveAgeAnswer } from "@/lib/server/age-answer";
import { requireSession } from "@/lib/server/require-user";

const ageSchema = z
  .object({
    month: z.number().int().min(1).max(12),
    year: z
      .number()
      .int()
      .min(1900)
      .refine((year) => year <= new Date().getUTCFullYear()),
    inIndia: z.boolean().optional(),
  })
  .strict();

/** Answers the age question once. `undefined` means: ask whether they live in India, then call again. */
export const answerAge = createServerFn({ method: "POST" })
  .validator((input: unknown) => ageSchema.parse(input))
  .handler(async ({ data }) => {
    const { id } = await requireSession();
    const earlier = await readAgeAnswer(id);
    if (earlier) return { answer: earlier };
    const answer = checkAge(data, data.inIndia);
    return { answer: answer && (await saveAgeAnswer(id, answer)) };
  });
