import type { CanvasNodeData } from "./types";

/**
 * Copies node data containers while keeping immutable media strings shared.
 * Avoids re-serializing megabyte data URLs on history, clipboard and duplicate paths.
 */
export function cloneNodeData(data: CanvasNodeData): CanvasNodeData {
  if (!data || typeof data !== "object") return data;
  const source = data as unknown as Record<string, unknown>;
  const copy: Record<string, unknown> = { ...source };
  if (Array.isArray(copy.texts)) {
    copy.texts = copy.texts.map((slot) =>
      slot && typeof slot === "object"
        ? { ...(slot as Record<string, unknown>) }
        : slot,
    );
  }
  if (Array.isArray(copy.images)) {
    copy.images = copy.images.map((slot) =>
      slot && typeof slot === "object"
        ? { ...(slot as Record<string, unknown>) }
        : slot,
    );
  }
  return copy as unknown as CanvasNodeData;
}
