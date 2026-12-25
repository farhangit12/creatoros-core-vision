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

// Free Groq models disappear now and then (two did in 2026). This one then answers 404, the router moves on to
// the next model below and logs a warning. Its limit is about 8,000 tokens a minute, so busy moments use them too.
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
