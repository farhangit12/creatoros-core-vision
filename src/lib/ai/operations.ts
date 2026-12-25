export type AiFeature = "chat" | "script-studio" | "image-studio" | "thumbnail-studio" | "agents";

export type TextOperation =
  "chat" | "script.generate" | "script.rewrite" | "image.prompt" | "image.check";

export type ImageOperation = "image.generate" | "thumbnail.generate" | "image.variation";

export type AiOperation = TextOperation | ImageOperation | "generation.status";
