export type AiFeature = "chat" | "script-studio" | "image-studio" | "thumbnail-studio";

export type TextOperation =
  | "chat"
  | "script.generate"
  | "script.rewrite";

export type ImageOperation = "image.generate" | "thumbnail.generate" | "image.variation";

export type AiOperation = TextOperation | ImageOperation | "generation.status";
