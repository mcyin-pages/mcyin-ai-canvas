import {
  createContext,
  useContext,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { CanvasNode } from "../../lib/types";

/**
 * Tiny external store for the hovered node id. Hover changes only re-render the
 * floating hover toolbar leaf instead of the whole canvas editor.
 */
export type CanvasHoverStore = {
  getSnapshot: () => string | null;
  subscribe: (listener: () => void) => () => void;
  setHoveredNodeId: Dispatch<SetStateAction<string | null>>;
};

export function createCanvasHoverStore(): CanvasHoverStore {
  let hoveredNodeId: string | null = null;
  const listeners = new Set<() => void>();

  const setHoveredNodeId: Dispatch<SetStateAction<string | null>> = (
    action,
  ) => {
    const next = typeof action === "function" ? action(hoveredNodeId) : action;
    if (next === hoveredNodeId) return;
    hoveredNodeId = next;
    for (const listener of listeners) listener();
  };

  return {
    getSnapshot: () => hoveredNodeId,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setHoveredNodeId,
  };
}

export type CanvasHoverContextValue = {
  store: CanvasHoverStore;
  getNodes: () => CanvasNode[];
};

export const CanvasHoverContext = createContext<CanvasHoverContextValue | null>(
  null,
);

export function useCanvasHover(): CanvasHoverContextValue {
  const context = useContext(CanvasHoverContext);
  if (!context)
    throw new Error("useCanvasHover must be used inside CanvasHoverContext");
  return context;
}
