export type AiFeature = "chat" | "script-studio" | "image-studio" | "thumbnail-studio";

export type TextOperation =
  | "chat"
  | "script.generate"
  | "script.rewrite"
  | "structured.generate";

export type ImageOperation = "image.generate" | "thumbnail.generate" | "image.variation";

export type AiOperation = TextOperation | ImageOperation | "generation.status";

export const textOperations: readonly TextOperation[] = [
  "chat",
  "script.generate",
  "script.rewrite",
  "structured.generate",
];

export const imageOperations: readonly ImageOperation[] = [
  "image.generate",
  "thumbnail.generate",
  "image.variation",
];
