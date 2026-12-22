import {
  useCallback,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

/**
 * Pointer capture gestures for touch multi-select and short taps. Panel
 * suppression policy is delegated to useCanvasNodePanel, which scopes it to
 * narrow screens.
 */
export function useCanvasTapGestures({
  multiSelectMode,
  toggleNodeSelection,
  clearPanelSuppression,
  suppressPanelNode,
}: {
  multiSelectMode: boolean;
  toggleNodeSelection: (id: string) => void;
  clearPanelSuppression: () => void;
  suppressPanelNode: (id: string) => void;
}) {
  const multiSelectPointerRef = useRef<{
    id: string;
    pointerId: number;
    x: number;
    y: number;
  } | null>(null);
  const tapPointerRef = useRef<{
    id: string;
    pointerId: number;
    x: number;
    y: number;
    startedAt: number;
  } | null>(null);

  // Touch screens cannot hold Shift/Ctrl to add to a selection. In multi-select
  // mode, a tap on a node toggles its selection. We detect taps from pointer
  // events in the capture phase (not `click`) because embedded players / inputs
  // inside nodes can swallow click events; the distance check ignores drags.
  const handleCanvasPointerDownCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      multiSelectPointerRef.current = null;
      tapPointerRef.current = null;
      if (event.button !== 0) return;
      const target = event.target as Element | null;
      const nodeElement = target?.closest?.(".react-flow__node") ?? null;
      const nodeId = nodeElement?.getAttribute("data-id");
      if (nodeId && !target?.closest?.(".react-flow__resize-control")) {
        tapPointerRef.current = {
          id: nodeId,
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          startedAt: performance.now(),
        };
      }
      if (!multiSelectMode) return;
      if (
        !target ||
        !nodeElement ||
        target.closest(".react-flow__resize-control")
      )
        return;
      if (!nodeId) return;
      multiSelectPointerRef.current = {
        id: nodeId,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
    },
    [multiSelectMode],
  );

  const handleCanvasPointerUpCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!multiSelectMode) return;
      const start = multiSelectPointerRef.current;
      multiSelectPointerRef.current = null;
      if (!start || start.pointerId !== event.pointerId) return;
      const target = event.target as Element | null;
      const nodeElement = target?.closest?.(".react-flow__node");
      if (!nodeElement || nodeElement.getAttribute("data-id") !== start.id)
        return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10)
        return;
      event.preventDefault();
      event.stopPropagation();
      toggleNodeSelection(start.id);
    },
    [multiSelectMode, toggleNodeSelection],
  );

  // Swallow React Flow's default single-select click on nodes and its
  // clear-selection click on the pane after our pointer handlers ran.
  const handleCanvasClickCapture = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const target = event.target as Element | null;
      if (!target) return;
      const tap = tapPointerRef.current;
      const tappedNodeId = target
        .closest(".react-flow__node")
        ?.getAttribute("data-id");
      if (
        tap &&
        tappedNodeId === tap.id &&
        performance.now() - tap.startedAt < 400 &&
        Math.hypot(event.clientX - tap.x, event.clientY - tap.y) <= 10
      ) {
        // A completed short tap on a node reopens its configuration sheet after
        // a long-press menu suppressed it. Clear only on click, after React
        // Flow's selection click has finished, so the newly mounted sheet does
        // not swallow this same tap.
        tapPointerRef.current = null;
        if (
          target.closest(
            "[data-canvas-text-result], [data-canvas-video-result]",
          )
        ) {
          // Tapping a text or video result on touch screens is for reading,
          // copying or controlling playback — keep the mobile configuration
          // sheet closed (the panel controller ignores suppression on wider
          // screens).
          suppressPanelNode(tap.id);
        } else {
          clearPanelSuppression();
        }
      }
      if (!multiSelectMode) return;
      if (
        target.closest(".react-flow__node") ||
        target.closest(".react-flow__pane")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    [clearPanelSuppression, multiSelectMode, suppressPanelNode],
  );

  return {
    handleCanvasPointerDownCapture,
    handleCanvasPointerUpCapture,
    handleCanvasClickCapture,
  };
}
