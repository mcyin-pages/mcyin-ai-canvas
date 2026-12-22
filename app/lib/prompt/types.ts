export type TokenPreview = {
  valid: boolean;
  kind: "note" | "text" | "image" | "group" | "picture" | "audio" | "invalid";
  title: string;
  subtitle?: string;
  text?: string;
  imageUrl?: string;
  reason?: string;
};

export type PromptSegment =
  | { type: "text"; value: string; start: number; end: number }
  | {
      type: "token";
      raw: string;
      tokenKind: "mention" | "picture" | "audio";
      start: number;
      end: number;
      preview: TokenPreview;
    };
