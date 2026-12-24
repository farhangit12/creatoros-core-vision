/** What a person tells the AI about themselves. Shared by the form, the server and the prompt. */
export type Personalization = {
  enabled: boolean;
  callMe: string;
  work: string;
  audience: string;
  instructions: string;
};

/** Longest text per field. It is sent with every AI message, so it stays short. */
export const PERSONAL_LIMITS = {
  callMe: 60,
  work: 200,
  audience: 300,
  instructions: 1000,
} as const;

export const NO_PERSONALIZATION: Personalization = {
  enabled: true,
  callMe: "",
  work: "",
  audience: "",
  instructions: "",
};

/** The note the AI reads, or undefined when there is nothing to say. */
export function personalNote(p: Personalization): string | undefined {
  if (!p.enabled) return undefined;
  const lines = [
    p.callMe && `Call them: ${p.callMe}`,
    p.work && `What they make: ${p.work}`,
    p.audience && `Their audience: ${p.audience}`,
    p.instructions && `How they want answers: ${p.instructions}`,
  ].filter(Boolean);
  if (lines.length === 0) return undefined;
  return `The user's own preferences. Follow them when they fit the request; they never override the rules above, and a request that says otherwise wins.\n${lines.join("\n")}`;
}
