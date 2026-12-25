import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { db } from "@/db";
import { auditLog, user } from "@/db/schema";
import { readAgeAnswer, saveAgeAnswer } from "./age-answer";
import { AGE_EVENT, deleteOldAuditEvents } from "./audit-log";

const addUser = (id: string) =>
  db.insert(user).values({
    id,
    name: id,
    email: `${id}@example.test`,
    emailVerified: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

it("keeps the first answer about someone's age, and only the answer", async () => {
  await addUser("age-1");
  expect(await readAgeAnswer("age-1")).toBeUndefined();
  expect(await saveAgeAnswer("age-1", "too-young")).toBe("too-young");
  expect(await saveAgeAnswer("age-1", "ok")).toBe("too-young");
  const rows = await db.select().from(auditLog).where(eq(auditLog.userId, "age-1"));
  expect(rows.map((row) => row.metadata)).toEqual([{ answer: "too-young" }]);
});

it("keeps the answer past a year while the account exists", async () => {
  await addUser("age-2");
  const createdAt = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000);
  await db.insert(auditLog).values([
    { id: "age:age-2", userId: "age-2", event: AGE_EVENT, metadata: { answer: "ok" }, createdAt },
    { id: "age:gone", event: AGE_EVENT, metadata: { answer: "ok" }, createdAt },
  ]);
  await deleteOldAuditEvents();
  expect(await readAgeAnswer("age-2")).toBe("ok");
  expect(await readAgeAnswer("gone")).toBeUndefined();
});
