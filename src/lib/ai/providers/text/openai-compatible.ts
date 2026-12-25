import {
  ProviderHttpError,
  type TextProvider,
  type TextProviderRequest,
  type TextProviderResult,
} from "../types";
import type { TextOperation } from "../../operations";
import {
  buildChatMessages,
  buildImagePromptMessages,
  buildPictureCheckMessages,
  buildRewritePrompt,
  buildScriptMessages,
  type PromptMessage,
} from "../../prompts";
import { warnIfProviderNearLimit } from "@/lib/server/free-limits";
import { streamChatCompletion, type StreamedCompletion } from "./openai-stream";

// Output-token ceilings. script.generate covers the worst case (3 options at ~900 tokens each, plus JSON).
// CREDIT_ESTIMATES in lib/credits.ts promises a maximum price based on these: change them together.
const MAX_TOKENS: Record<TextOperation, number> = {
  chat: 2048,
  "script.generate": 4096,
  "script.rewrite": 1024,
  "image.prompt": 1024,
  "image.check": 512,
};
// The model thinks longer in "best" mode, and that thinking counts as output. Stays under Groq's 8,000
// tokens a minute together with the request itself.
const BEST_SCRIPT_MAX_TOKENS = 6144;

/** Reasoning settings, which differ per model; sent only to models known to accept them. */
function reasoningOptions(request: TextProviderRequest): Record<string, unknown> {
  // Without this, Qwen writes its thinking into the reply.
  if (request.model.startsWith("qwen/")) return { reasoning_format: "hidden" };
  if (!request.model.startsWith("openai/gpt-oss")) return {};
  if (request.metadata?.["quality"] === "best") return { reasoning_effort: "high" };
  if (request.operation === "image.prompt" || request.operation === "image.check")
    return { reasoning_effort: "low" };
  return {};
}

/** Script Studio's Creativity slider, 0 to 1: careful wording at 0.4, freer at 1.2. */
function temperatureOption({ metadata }: TextProviderRequest): { temperature?: number } {
  const creativity = metadata?.["creativity"];
  if (typeof creativity !== "number") return {};
  return { temperature: Number((0.4 + 0.8 * creativity).toFixed(2)) };
}

function toResult(completion: StreamedCompletion, label: string): TextProviderResult {
  const { finishReason, usage } = completion;
  const content = completion.content.trim();
  // Reasoning models can spend the whole token limit before writing anything. Never charge for that:
  // as a 502 it makes the router try the next model.
  if (!content) throw new ProviderHttpError(`${label} returned an empty reply.`, 502);
  const promptTokens = usage?.prompt_tokens ?? 0;
  const completionTokens = usage?.completion_tokens ?? 0;
  return {
    content,
    finishReason:
      finishReason === "length"
        ? "length"
        : !finishReason || finishReason === "stop"
          ? "stop"
          : "error",
    usage: {
      promptTokens,
      completionTokens,
      totalTokens: usage?.total_tokens ?? promptTokens + completionTokens,
    },
  };
}

function buildMessages(request: TextProviderRequest): PromptMessage[] {
  switch (request.operation) {
    case "chat":
      return buildChatMessages(request);
    case "script.generate":
      return buildScriptMessages(request);
    case "script.rewrite":
      return [{ role: "user", content: buildRewritePrompt(request) }];
    case "image.prompt":
      return buildImagePromptMessages(request.prompt ?? "");
    case "image.check":
      return buildPictureCheckMessages(request.prompt ?? "");
  }
}

/**
 * A text provider for any service with an OpenAI-style chat-completions API (Groq, OpenRouter). The key is
 * only read here, on the server. The model comes from registry.ts through the request.
 */
export function createOpenAiCompatibleProvider(config: {
  id: string;
  label: string;
  url: string;
  apiKeyEnv: string;
  extraBody?: Record<string, unknown>;
}): TextProvider {
  const { id, label, url } = config;
  const getApiKey = () => {
    const apiKey = process.env[config.apiKeyEnv];
    if (!apiKey) throw new Error(`${config.apiKeyEnv} is not configured on the server.`);
    return apiKey;
  };
  const buildBody = (request: TextProviderRequest) => ({
    model: request.model,
    messages: buildMessages(request),
    max_tokens:
      request.metadata?.["quality"] === "best"
        ? BEST_SCRIPT_MAX_TOKENS
        : MAX_TOKENS[request.operation],
    ...temperatureOption(request),
    ...reasoningOptions(request),
    ...config.extraBody,
  });

  return {
    id,
    label,

    async generate(request) {
      const response = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${getApiKey()}`, "Content-Type": "application/json" },
        body: JSON.stringify(buildBody(request)),
        signal: request.signal ?? null,
      });
      const json = (await response.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string }; finish_reason?: string | null }>;
        usage?: StreamedCompletion["usage"];
        error?: { message?: string };
      };
      const errorMessage = json.error?.message ?? "";
      warnIfProviderNearLimit(`${label} (${request.model})`, response, errorMessage);
      if (!response.ok) {
        throw new ProviderHttpError(
          errorMessage || `${label} request failed with status ${response.status}.`,
          response.status,
          response.headers,
        );
      }
      const choice = json.choices?.[0];
      return toResult(
        {
          content: choice?.message?.content ?? "",
          finishReason: choice?.finish_reason,
          usage: json.usage,
        },
        label,
      );
    },

    async generateStream(request, onDelta) {
      if (request.operation !== "chat") {
        throw new Error(`${label} text provider does not stream operation "${request.operation}".`);
      }
      const completion = await streamChatCompletion({
        url,
        apiKey: getApiKey(),
        label,
        body: buildBody(request),
        signal: request.signal,
        onDelta,
        onResponse: (response, errorMessage) =>
          warnIfProviderNearLimit(`${label} (${request.model})`, response, errorMessage),
      });
      return toResult(completion, label);
    },
  };
}
