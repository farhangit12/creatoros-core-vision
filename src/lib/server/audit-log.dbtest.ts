import { expect, it } from "vitest";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { deleteOldAuditEvents } from "./audit-log";

it("deletes security log entries older than 90 days and keeps newer ones", async () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  await db.insert(auditLog).values([
    { id: "old", event: "password_changed", createdAt: daysAgo(91) },
    { id: "recent", event: "password_changed", createdAt: daysAgo(89) },
    { id: "new", event: "password_changed" },
  ]);
  await deleteOldAuditEvents();
  const ids = (await db.select({ id: auditLog.id }).from(auditLog)).map((row) => row.id);
  expect(ids).not.toContain("old");
  expect(ids).toEqual(expect.arrayContaining(["recent", "new"]));
});
