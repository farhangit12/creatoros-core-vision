import { beforeEach, expect, it, vi } from "vitest";

const generateText = vi.hoisted(() => vi.fn());
vi.mock("./router", () => ({ generateText }));
vi.mock("@/lib/server/logger", () => ({ logger: { warn: vi.fn() } }));
import { assertPictureAllowed } from "./picture-check";

const answers = (content: string) => generateText.mockResolvedValue({ result: { content } });
beforeEach(() => generateText.mockReset());

it("lets an ordinary request through", async () => {
  answers("OK");
  await expect(assertPictureAllowed("a desk by a window", undefined)).resolves.toBeUndefined();
});

it.each([
  ["SEXUAL", "sexual or nude"],
  ["child.", "sexual or nude"],
  ["PERSON", "real person"],
])("refuses when the AI answers %s", async (answer, message) => {
  answers(answer);
  await expect(assertPictureAllowed("une demande")).rejects.toThrow(message);
});

it("refuses the clearest words without asking the AI", async () => {
  await expect(assertPictureAllowed("a calm beach", "naked woman")).rejects.toThrow("sexual");
  expect(generateText).not.toHaveBeenCalled();
});

it("keeps the word list's answer when the AI is down or unclear", async () => {
  generateText.mockRejectedValue(new Error("429"));
  await expect(assertPictureAllowed("a red car")).resolves.toBeUndefined();
  answers("I am not sure");
  await expect(assertPictureAllowed("a red car")).resolves.toBeUndefined();
});

it("does not ask about an empty request", async () => {
  await assertPictureAllowed(undefined, " ");
  expect(generateText).not.toHaveBeenCalled();
});
