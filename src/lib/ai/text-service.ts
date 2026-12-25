import { resolveOperation } from "./registry";
import { generateText } from "./router";
import { usageLogger } from "./usage";
import { estimateTextCostMicros } from "./cost";
import { sanitizeOutput } from "./guardrails";
import { parseScriptOptions } from "./script-output";
import type { ScriptQuality } from "@/lib/credits";
import type { ChatMessage, GenerationRecord, ScriptOption } from "./types";

export interface ChatParams {
  userId: string;
  messages: ChatMessage[];
  conversationId?: string;
  personal?: string | undefined;
  tone?: string;
  model?: string;
  /** When set, the reply is streamed chunk by chunk through this callback. */
  onDelta?: (text: string) => void;
  /** Called when the AI is busy and the message waits its turn. */
  onBusy?: () => void;
  /** Aborting it cancels the model call (see GenerationCancelledError). */
  signal?: AbortSignal;
}

export interface ChatResult {
  message: ChatMessage;
  /** A backup model answered because the main one was busy or down. */
  usedBackup: boolean;
  generation: GenerationRecord;
}

export async function chat(params: ChatParams): Promise<ChatResult> {
  const config = resolveOperation("chat");
  const model = params.model ?? config.model;
  const generation = usageLogger.start({
    userId: params.userId,
    feature: config.feature,
    operation: config.operation,
    provider: config.provider,
    model,
    conversationId: params.conversationId,
    // The conversation itself is kept in one place only (ai_messages), so deleting a chat deletes it.
    input: { tone: params.tone },
  });

  try {
    const routed = await generateText(
      "chat",
      {
        messages: params.messages,
        metadata: { tone: params.tone, personal: params.personal },
        ...(params.signal ? { signal: params.signal } : {}),
      },
      params.model,
      params.onDelta,
      params.onBusy,
    );
    const message: ChatMessage = { role: "assistant", content: routed.result.content };
    const completed = usageLogger.complete(generation.id, {
      usage: routed.result.usage,
      costMicros: estimateTextCostMicros(routed.provider, routed.result.usage),
      provider: routed.provider,
      model: routed.model,
    });
    return { message, usedBackup: routed.fellBack, generation: completed };
  } catch (error) {
    usageLogger.fail(
      generation.id,
      error instanceof Error ? error.message : "Chat generation failed.",
    );
    throw error;
  }
}

export interface GenerateScriptParams {
  userId: string;
  topic: string;
  platform: string;
  contentType: string;
  duration: string;
  tone: string;
  language: string;
  creativity: number;
  multiOption: boolean;
  quality: ScriptQuality;
  audience?: string;
  /** What the person told us about themselves (lib/personalization). */
  personal?: string | undefined;
  conversationId?: string;
  model?: string;
  onBusy?: () => void;
}

export interface GenerateScriptResult {
  options: ScriptOption[];
  usedBackup: boolean;
  generation: GenerationRecord;
}

export async function generateScript({
  personal,
  onBusy,
  ...params
}: GenerateScriptParams): Promise<GenerateScriptResult> {
  const config = resolveOperation("script.generate");
  const model = params.model ?? config.model;
  const generation = usageLogger.start({
    userId: params.userId,
    feature: config.feature,
    operation: config.operation,
    provider: config.provider,
    model,
    conversationId: params.conversationId,
    input: params,
  });

  try {
    const routed = await generateText(
      "script.generate",
      {
        prompt: params.topic,
        metadata: {
          platform: params.platform,
          contentType: params.contentType,
          duration: params.duration,
          tone: params.tone,
          language: params.language,
          creativity: params.creativity,
          optionCount: params.multiOption ? 3 : 1,
          quality: params.quality,
          audience: params.audience,
          personal,
        },
      },
      params.model,
      undefined,
      onBusy,
    );
    const options = parseScriptOptions(routed.result.content);
    const completed = usageLogger.complete(generation.id, {
      output: options,
      usage: routed.result.usage,
      costMicros: estimateTextCostMicros(routed.provider, routed.result.usage),
      provider: routed.provider,
      model: routed.model,
    });
    return { options, usedBackup: routed.fellBack, generation: completed };
  } catch (error) {
    usageLogger.fail(
      generation.id,
      error instanceof Error ? error.message : "Script generation failed.",
    );
    throw error;
  }
}

export interface RewriteScriptParams {
  userId: string;
  sectionText: string;
  action: string;
  tone?: string;
  conversationId?: string;
  model?: string;
}

export interface RewriteScriptResult {
  text: string;
  generation: GenerationRecord;
}

export async function rewriteScript(params: RewriteScriptParams): Promise<RewriteScriptResult> {
  const config = resolveOperation("script.rewrite");
  const model = params.model ?? config.model;
  const generation = usageLogger.start({
    userId: params.userId,
    feature: config.feature,
    operation: config.operation,
    provider: config.provider,
    model,
    conversationId: params.conversationId,
    input: { sectionText: params.sectionText, action: params.action, tone: params.tone },
  });

  try {
    const routed = await generateText(
      "script.rewrite",
      { prompt: params.sectionText, metadata: { action: params.action, tone: params.tone } },
      params.model,
    );
    const completed = usageLogger.complete(generation.id, {
      output: routed.result.content,
      usage: routed.result.usage,
      costMicros: estimateTextCostMicros(routed.provider, routed.result.usage),
      provider: routed.provider,
      model: routed.model,
    });
    return { text: routed.result.content, generation: completed };
  } catch (error) {
    usageLogger.fail(
      generation.id,
      error instanceof Error ? error.message : "Script rewrite failed.",
    );
    throw error;
  }
}

/** Turns a short idea into a detailed image prompt. */
export async function writeImagePrompt(params: {
  userId: string;
  idea: string;
}): Promise<{ prompt: string; generation: GenerationRecord }> {
  const config = resolveOperation("image.prompt");
  const generation = usageLogger.start({
    userId: params.userId,
    feature: config.feature,
    operation: config.operation,
    provider: config.provider,
    model: config.model,
    input: { idea: params.idea },
  });
  try {
    const routed = await generateText("image.prompt", { prompt: params.idea });
    const prompt = sanitizeOutput(routed.result.content, 1500).trim();
    const completed = usageLogger.complete(generation.id, {
      output: prompt,
      usage: routed.result.usage,
      costMicros: estimateTextCostMicros(routed.provider, routed.result.usage),
      provider: routed.provider,
      model: routed.model,
    });
    return { prompt, generation: completed };
  } catch (error) {
    usageLogger.fail(generation.id, error instanceof Error ? error.message : "Prompt failed.");
    throw error;
  }
}
