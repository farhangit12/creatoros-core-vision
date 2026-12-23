import { createOpenAiCompatibleProvider } from "./openai-compatible";

export const groqTextProvider = createOpenAiCompatibleProvider({
  id: "groq",
  label: "Groq",
  url: "https://api.groq.com/openai/v1/chat/completions",
  apiKeyEnv: "GROQ_API_KEY",
});
