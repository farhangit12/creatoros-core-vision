import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/server/require-user";
import { getRequest } from "@tanstack/react-start/server";
import { and, count, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { sendFeedbackEmail } from "@/lib/server/email";
import { recordAuditEvent } from "@/lib/server/audit-log";

// Every message is an email from the shared free Resend quota (100 a day for the whole app).
const MAX_FEEDBACK_PER_DAY = 5;

const feedbackSchema = z
  .object({
    message: z.string().trim().min(1, "Please write a message.").max(4000),
    route: z.string().trim().max(200).optional(),
  })
  .strict();

/** In-app feedback/bug-report submission -- emails the support inbox via the
 * existing Resend integration. No new table; not persisted beyond the email. */
export const submitFeedback = createServerFn({ method: "POST" })
  .validator((input: unknown) => feedbackSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const [sent] = await db
      .select({ value: count() })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.userId, user.id),
          eq(auditLog.event, "feedback_submitted"),
          gte(auditLog.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000)),
        ),
      );
    if ((sent?.value ?? 0) >= MAX_FEEDBACK_PER_DAY) {
      throw new UserError("You've sent a lot of feedback today. Please try again tomorrow.");
    }
    await sendFeedbackEmail({
      fromName: user.name,
      fromEmail: user.email,
      route: data.route ?? "unknown",
      message: data.message,
    });
    await recordAuditEvent({
      userId: user.id,
      event: "feedback_submitted",
      metadata: { route: data.route ?? null },
      request: getRequest(),
    });
    return { ok: true as const };
  });
