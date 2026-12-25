import type { AiFeature, AiOperation } from "./operations";

export type ChatRole = "user" | "assistant" | "system";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

type GenerationStatus = "pending" | "processing" | "completed" | "failed";

/**
 * One AI call, the same shape for every provider. Mirrors the `ai_generations` table (src/db/schema.ts).
 */
export interface GenerationRecord {
  id: string;
  userId: string;
  feature: AiFeature;
  operation: AiOperation;
  provider: string;
  model: string;
  conversationId: string | null;
  status: GenerationStatus;
  input: unknown;
  output: unknown;
  usage: TokenUsage | null;
  costCents: number | null;
  costMicros: number | null;
  errorMessage: string | null;
  durationMs: number | null;
  createdAt: string;
  completedAt: string | null;
}

interface ScriptSection {
  id: string;
  label: string;
  text: string;
}

export interface ScriptOption {
  key: string;
  label: string;
  recommended: boolean;
  rationale?: string | undefined;
  sections: ScriptSection[];
}

export interface ImageAsset {
  id: string;
  url: string;
  width: number;
  height: number;
  variantIndex: number;
}

export interface ThumbnailVariation {
  id: string;
  label: string;
  rationale: string;
  asset: ImageAsset;
}
