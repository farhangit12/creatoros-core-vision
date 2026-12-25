import { describe, expect, it } from "vitest";
import { buildChatMessages, buildScriptMessages } from "./ai/prompts";
import { NO_PERSONALIZATION, personalNote } from "./personalization";

const filled = { ...NO_PERSONALIZATION, callMe: "Sam", instructions: "Short sentences" };

describe("personalNote", () => {
  it("has only what was filled in", () => {
    const note = personalNote(filled);
    expect(note).toContain("Call them: Sam");
    expect(note).toContain("How they want answers: Short sentences");
    expect(note).not.toContain("audience");
  });
  it("is nothing when empty or switched off", () => {
    expect(personalNote(NO_PERSONALIZATION)).toBeUndefined();
    expect(personalNote({ ...filled, enabled: false })).toBeUndefined();
  });
  it("comes after the assistant's own rules, and reaches scripts too", () => {
    const personal = personalNote(filled);
    const [system] = buildChatMessages({
      operation: "chat",
      model: "m",
      metadata: { personal },
      messages: [],
    });
    expect(system!.content.indexOf("AI assistant inside Cognition AI")).toBeLessThan(
      system!.content.indexOf("Call them: Sam"),
    );
    expect(
      buildScriptMessages({
        operation: "script.generate",
        model: "m",
        prompt: "x",
        metadata: { personal },
      })[0]!.content,
    ).toContain("Call them: Sam");
  });
});
