/** The main models in use. The registry runs these ids and the "Free models" list shows these names, so they can't differ. */
export const TEXT_MODEL = { id: "openai/gpt-oss-120b", name: "GPT-OSS 120B" } as const;
export const IMAGE_MODEL = {
  id: "@cf/black-forest-labs/flux-2-klein-4b",
  name: "FLUX.2 klein 4B",
} as const;
/** Reads picture requests before they run. A Groq preview model, so it can disappear: see picture-check.ts. */
export const SAFETY_MODEL = { id: "openai/gpt-oss-safeguard-20b" } as const;
