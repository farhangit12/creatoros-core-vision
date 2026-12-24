import { describe, expect, it } from "vitest";
import { briefSummary, nearestDuration, readBrief } from "./brief";
import { matchCommand } from "./intent";

describe("readBrief", () => {
  it("reads the topic, platform, length and tone out of one sentence", () => {
    const { command, brief } = readBrief(
      "write a 60s instagram script about budget cameras in a friendly tone",
    );
    expect(brief).toEqual({
      topic: "budget cameras",
      platform: "instagram",
      tone: "Friendly",
      length: 60,
    });
    expect(matchCommand(command).targets[0]?.id).toBe("script");
    expect(briefSummary(brief!)).toBe("Instagram · 60s · Friendly");
  });
  it("accepts the platform at the end", () => {
    expect(readBrief("make a thumbnail about night trains for youtube").brief).toEqual({
      topic: "night trains",
      platform: "youtube",
    });
  });
  it("leaves the topic's own words alone", () => {
    expect(readBrief("write a script about minimal desk setups on instagram ads").brief).toEqual({
      topic: "minimal desk setups on instagram ads",
    });
  });
  it.each(["script studio", "write a script about ", "about"])("%s has no brief", (q) => {
    expect(readBrief(q)).toEqual({ command: q, brief: null });
  });
});

describe("nearestDuration", () => {
  const youtube = ["Under 60s", "3–5 min", "8–12 min", "20 min+"];
  it.each([
    [45, "Under 60s"],
    [300, "3–5 min"],
    [600, "8–12 min"],
    [1500, "20 min+"],
  ])("%s seconds", (s, label) => expect(nearestDuration(youtube, s)).toBe(label));
});
