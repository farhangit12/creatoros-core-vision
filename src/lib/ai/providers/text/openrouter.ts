import { createOpenAiCompatibleProvider } from "./openai-compatible";

export const openrouterTextProvider = createOpenAiCompatibleProvider({
  id: "openrouter",
  label: "OpenRouter",
  url: "https://openrouter.ai/api/v1/chat/completions",
  apiKeyEnv: "OPENROUTER_API_KEY",
  // Only use model providers that do not collect prompts; the request fails if none is available.
  extraBody: { provider: { data_collection: "deny" } },
});
