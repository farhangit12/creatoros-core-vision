import { ProviderHttpError } from "../types";

/**
 * Shared streaming reader for OpenAI-compatible chat-completions APIs (Groq,
 * OpenRouter). Provider output is untrusted: it is only ever appended as text,
 * and total size is capped so a runaway stream can't exhaust memory.
 */
export interface StreamedCompletion {
  content: string;
  finishReason: string | null | undefined;
  usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | undefined;
}

interface StreamChunk {
  choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
  usage?: StreamedCompletion["usage"];
  x_groq?: { usage?: StreamedCompletion["usage"] };
  error?: { message?: string };
}

const MAX_STREAMED_CHARS = 40_000;

/** Parses one SSE `data:` payload; returns false once the stream is done. */
function applyChunk(
  raw: string,
  acc: StreamedCompletion,
  onDelta: (text: string) => void,
): boolean {
  if (raw === "[DONE]") return false;
  let chunk: StreamChunk;
  try {
    chunk = JSON.parse(raw) as StreamChunk;
  } catch {
    return true; // ignore a malformed keep-alive/partial line
  }
  if (chunk.error) {
    throw new ProviderHttpError(chunk.error.message ?? "Provider stream error.", 502);
  }
  const usage = chunk.usage ?? chunk.x_groq?.usage;
  if (usage) acc.usage = usage;
  const choice = chunk.choices?.[0];
  if (choice?.finish_reason) acc.finishReason = choice.finish_reason;
  const delta = choice?.delta?.content;
  if (delta && acc.content.length < MAX_STREAMED_CHARS) {
    acc.content += delta;
    onDelta(delta);
  }
  return true;
}

export async function streamChatCompletion(params: {
  url: string;
  apiKey: string;
  label: string;
  body: Record<string, unknown>;
  signal: AbortSignal | undefined;
  onDelta: (text: string) => void;
  /** Called once with the response, plus the error text when it failed. */
  onResponse?: (response: Response, errorMessage: string) => void;
}): Promise<StreamedCompletion> {
  const response = await fetch(params.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${params.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      ...params.body,
      stream: true,
      stream_options: { include_usage: true },
    }),
    signal: params.signal ?? null,
  });

  if (!response.ok || !response.body) {
    let message = `${params.label} request failed with status ${response.status}.`;
    try {
      const json = (await response.json()) as { error?: { message?: string } };
      if (json.error?.message) message = json.error.message;
    } catch {
      // keep the generic message
    }
    params.onResponse?.(response, message);
    throw new ProviderHttpError(message, response.ok ? 502 : response.status, response.headers);
  }

  params.onResponse?.(response, "");

  const acc: StreamedCompletion = { content: "", finishReason: undefined, usage: undefined };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let done = false;
  try {
    while (!done) {
      const { value, done: streamEnded } = await reader.read();
      if (streamEnded) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline !== -1 && !done) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line.startsWith("data:")) {
          done = !applyChunk(line.slice(5).trim(), acc, params.onDelta);
        }
        newline = buffer.indexOf("\n");
      }
    }
  } finally {
    // Release the connection even if we stopped early (done/abort/error).
    reader.cancel().catch(() => undefined);
  }
  return acc;
}
