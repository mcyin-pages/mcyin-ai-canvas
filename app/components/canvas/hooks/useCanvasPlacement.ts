import { useCallback, type MutableRefObject, type RefObject } from "react";
import type { ReactFlowInstance, XYPosition } from "@xyflow/react";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeKind,
} from "../../../lib/types";
import { NODE_ESTIMATES } from "../../../lib/projects";
import { findNonOverlappingPosition } from "../../../lib/canvas-commands";
import { resolveVisibleViewport } from "../../../lib/canvas-viewport";

type Padding = { top: string; right: string; bottom: string; left: string };

type UseCanvasPlacementOptions = {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>;
  wrapperRef: RefObject<HTMLDivElement | null>;
  nodesRef: MutableRefObject<CanvasNode[]>;
  needsViewportCheckRef: MutableRefObject<boolean>;
  fitPadding: Padding;
};

export function useCanvasPlacement({
  reactFlow,
  wrapperRef,
  nodesRef,
  needsViewportCheckRef,
  fitPadding,
}: UseCanvasPlacementOptions) {
  const getCanvasCenter = useCallback((): XYPosition => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    const centerX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const centerY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    return reactFlow.screenToFlowPosition({ x: centerX, y: centerY });
  }, [reactFlow, wrapperRef]);

  const findPositionForNewNode = useCallback(
    (kind: CanvasNodeKind, preferred?: XYPosition): XYPosition => {
      if (preferred) return preferred;
      const size = NODE_ESTIMATES[kind];
      const center = getCanvasCenter();
      const position = findNonOverlappingPosition(
        kind,
        center,
        nodesRef.current,
      );
      const rect = wrapperRef.current?.getBoundingClientRect();
      if (rect && nodesRef.current.length > 0) {
        const vp = reactFlow.getViewport();
        const left = -vp.x / vp.zoom;
        const top = -vp.y / vp.zoom;
        const right = (rect.width - vp.x) / vp.zoom;
        const bottom = (rect.height - vp.y) / vp.zoom;
        const padLeft = 78 / vp.zoom;
        const padTop = 76 / vp.zoom;
        const padRight = 28 / vp.zoom;
        const padBottom = 88 / vp.zoom;
        const fullyVisible =
          position.x >= left + padLeft &&
          position.y >= top + padTop &&
          position.x + size.w <= right - padRight &&
          position.y + size.h <= bottom - padBottom;
        if (!fullyVisible) {
          const targetX = position.x + size.w / 2;
          const targetY = position.y + size.h / 2;
          window.setTimeout(() => {
            void reactFlow.setCenter(targetX, targetY, {
              zoom: vp.zoom,
              duration: 260,
            });
          }, 20);
        }
      }
      return position;
    },
    [getCanvasCenter, nodesRef, reactFlow, wrapperRef],
  );

  /**
   * A saved viewport belongs to the screen that produced it (e.g. the desktop sample
   * framing, or a project last opened on a wider window). If no node would actually be
   * on screen at that viewport, fit the flow instead of leaving the user on a blank canvas.
   */
  const handleFlowInit = useCallback(
    (instance: ReactFlowInstance<CanvasNode, CanvasEdge>) => {
      if (!needsViewportCheckRef.current) return;
      needsViewportCheckRef.current = false;
      const wrapper = wrapperRef.current;
      if (!wrapper) return;
      const nextViewport = resolveVisibleViewport(
        nodesRef.current,
        instance.getViewport(),
        wrapper.clientWidth,
        wrapper.clientHeight,
        fitPadding,
      );
      if (!nextViewport) return;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          void instance.setViewport(nextViewport, { duration: 0 });
        });
      });
    },
    [fitPadding, needsViewportCheckRef, nodesRef, wrapperRef],
  );

  return { getCanvasCenter, findPositionForNewNode, handleFlowInit };
}
