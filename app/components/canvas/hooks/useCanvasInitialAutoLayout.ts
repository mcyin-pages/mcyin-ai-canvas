import {
  useEffect,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import { tidyCanvasLayout } from "../../../lib/layout";
import {
  fitCanvasAndFocusFirstNode,
  type CanvasFlowInstance,
  type FitPadding,
} from "../../../lib/canvas-view";

type UseCanvasInitialAutoLayoutOptions = {
  enabled: boolean;
  isNarrowScreen: boolean;
  fitPadding: FitPadding;
  reactFlow: CanvasFlowInstance;
  nodesRef: MutableRefObject<CanvasNode[]>;
  edgesRef: MutableRefObject<CanvasEdge[]>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  resetHistory: (nodes: CanvasNode[], edges: CanvasEdge[]) => void;
  focusNode: (id: string) => void;
  closeOverlays: () => void;
  onComplete: () => void;
};

/** Runs once after React Flow has measured the real node dimensions. */
export function useCanvasInitialAutoLayout({
  enabled,
  isNarrowScreen,
  fitPadding,
  reactFlow,
  nodesRef,
  edgesRef,
  setNodes,
  resetHistory,
  focusNode,
  closeOverlays,
  onComplete,
}: UseCanvasInitialAutoLayoutOptions): void {
  useEffect(() => {
    if (!enabled) return;
    let layoutFrame = 0;
    let fitFrame = 0;
    let viewFrame = 0;
    let cancelled = false;
    const measureFrame = window.requestAnimationFrame(() => {
      layoutFrame = window.requestAnimationFrame(() => {
        const currentEdges = edgesRef.current;
        const nextNodes = tidyCanvasLayout(nodesRef.current, currentEdges, {
          direction: isNarrowScreen ? "vertical" : "horizontal",
        });
        setNodes(nextNodes);
        closeOverlays();
        resetHistory(nextNodes, currentEdges);
        fitFrame = window.requestAnimationFrame(() => {
          viewFrame = window.requestAnimationFrame(() => {
            void fitCanvasAndFocusFirstNode({
              reactFlow,
              padding: fitPadding,
              duration: 0,
              nodes: nextNodes,
              isNarrowScreen,
              focusNode: (id) => {
                if (!cancelled) focusNode(id);
              },
            }).then(() => {
              if (!cancelled) onComplete();
            });
          });
        });
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(measureFrame);
      if (layoutFrame) window.cancelAnimationFrame(layoutFrame);
      if (fitFrame) window.cancelAnimationFrame(fitFrame);
      if (viewFrame) window.cancelAnimationFrame(viewFrame);
    };
  }, [
    closeOverlays,
    enabled,
    fitPadding,
    focusNode,
    isNarrowScreen,
    onComplete,
    reactFlow,
    resetHistory,
  ]);
}
