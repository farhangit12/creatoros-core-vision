import { IMAGE_MODEL, SAFETY_MODEL, TEXT_MODEL } from "./models";
import { cloudflareImageProvider } from "./providers/image/cloudflare";
import { openrouterTextProvider } from "./providers/text/openrouter";
import { groqTextProvider } from "./providers/text/groq";
import type { ImageProvider, TextProvider } from "./providers/types";
import type { AiFeature, ImageOperation, TextOperation } from "./operations";

export interface OperationConfig {
  operation: TextOperation | ImageOperation;
  feature: AiFeature;
  provider: string;
  model: string;
  /** Tried in order when the primary fails for an availability reason (429/404/5xx/timeout), per router.ts. */
  fallbacks?: { provider: string; model: string }[];
}

// ASCEND A3 (2026-08-18): llama-3.3-70b-versatile was removed from Groq's
// catalog entirely (confirmed via a live GET /openai/v1/models call against
// this project's key -- it's no longer in the list at all, and every chat/
// script request was failing with a real 404 "model does not exist"). Replaced
// with groq/compound-mini after checking the current live model list and
// testing real candidates against our actual prompts (chat, script.generate's
// JSON-array shape, script.rewrite) -- see router.ts's isRetryableProviderError
// comment for why a 404 correctly does NOT trigger fallback (dead model config,
// not a transient failure). compound-mini has a 70K TPM ceiling on this
// account (vs. 8K TPM shared by openai/gpt-oss-120b, openai/gpt-oss-20b, AND
// qwen/qwen3.6-27b -- confirmed via live x-ratelimit-limit-tokens response
// headers, so those three would hit the exact same collision that killed
// llama-3.3-70b-versatile's replacement candidates), verified live to return
// clean text/JSON with no markdown fences and no tool_calls for all three of
// our prompt shapes despite being one of Groq's tool-using "compound" systems.
// 2026-12-14: Groq decommissioned groq/compound and groq/compound-mini on
// 2026-09-21 (every request now fails with "model does not exist or you do not
// have access"). Switched to openai/gpt-oss-120b, which Groq's own deprecation
// table lists as a replacement. Known trade-off from the note above: it has an
// 8K TPM ceiling on this account, so busy periods return 429 and the router
// falls back (TEXT_FALLBACKS). Not yet verified live against this
// project's key -- check GET /openai/v1/models if this 404s.
const GROQ_TEXT_MODEL = TEXT_MODEL.id;
// Backups must not keep prompts (owner decision, 2026-12-23), which rules out the earlier free Nemotron
// model: NVIDIA logs prompts there. Groq limits each model separately, so more Groq models cover a
// busy primary. OpenRouter's free router covers a Groq outage, limited to providers that do not collect
// prompts (see providers/text/openrouter.ts); it fails if no free model qualifies.
const TEXT_FALLBACKS = [
  { provider: groqTextProvider.id, model: "openai/gpt-oss-20b" },
  // A Groq preview model: fine as a third choice, and it has its own daily allowance.
  { provider: groqTextProvider.id, model: "qwen/qwen3.6-27b" },
  { provider: openrouterTextProvider.id, model: "openrouter/free" },
];

// The one free Cloudflare model that also edits an existing picture (see providers/image/cloudflare.ts).
const CLOUDFLARE_IMAGE_MODEL = IMAGE_MODEL.id;

/**
 * Operation -> provider/model mapping. Picking a different provider or model
 * per operation is a change confined to this table.
 */
const registry: Record<TextOperation | ImageOperation, OperationConfig> = {
  chat: {
    operation: "chat",
    feature: "chat",
    provider: groqTextProvider.id,
    model: GROQ_TEXT_MODEL,
    fallbacks: TEXT_FALLBACKS,
  },
  "script.generate": {
    operation: "script.generate",
    feature: "script-studio",
    provider: groqTextProvider.id,
    model: GROQ_TEXT_MODEL,
    fallbacks: TEXT_FALLBACKS,
  },
  "script.rewrite": {
    operation: "script.rewrite",
    feature: "script-studio",
    provider: groqTextProvider.id,
    model: GROQ_TEXT_MODEL,
    fallbacks: TEXT_FALLBACKS,
  },
  "image.prompt": {
    operation: "image.prompt",
    feature: "image-studio",
    provider: groqTextProvider.id,
    model: GROQ_TEXT_MODEL,
    fallbacks: TEXT_FALLBACKS,
  },
  // Its own daily allowance, so it takes nothing from people's chats and scripts.
  "image.check": {
    operation: "image.check",
    feature: "image-studio",
    provider: groqTextProvider.id,
    model: SAFETY_MODEL.id,
    fallbacks: [{ provider: groqTextProvider.id, model: "openai/gpt-oss-20b" }],
  },
  "image.generate": {
    operation: "image.generate",
    feature: "image-studio",
    provider: cloudflareImageProvider.id,
    model: CLOUDFLARE_IMAGE_MODEL,
  },
  "thumbnail.generate": {
    operation: "thumbnail.generate",
    feature: "thumbnail-studio",
    provider: cloudflareImageProvider.id,
    model: CLOUDFLARE_IMAGE_MODEL,
  },
  "image.variation": {
    operation: "image.variation",
    feature: "image-studio",
    provider: cloudflareImageProvider.id,
    model: CLOUDFLARE_IMAGE_MODEL,
  },
};

const textProviders: Record<string, TextProvider> = {
  [openrouterTextProvider.id]: openrouterTextProvider,
  [groqTextProvider.id]: groqTextProvider,
};

const imageProviders: Record<string, ImageProvider> = {
  [cloudflareImageProvider.id]: cloudflareImageProvider,
};

export function resolveOperation(operation: TextOperation | ImageOperation): OperationConfig {
  return registry[operation];
}

export function getTextProviderById(providerId: string): TextProvider {
  const provider = textProviders[providerId];
  if (!provider) {
    throw new Error(`No text provider registered for id "${providerId}".`);
  }
  return provider;
}

function getImageProviderById(providerId: string): ImageProvider {
  const provider = imageProviders[providerId];
  if (!provider) {
    throw new Error(`No image provider registered for id "${providerId}".`);
  }
  return provider;
}

export function getImageProvider(operation: ImageOperation): ImageProvider {
  return getImageProviderById(resolveOperation(operation).provider);
}
