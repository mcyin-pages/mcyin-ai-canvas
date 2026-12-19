import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MouseEvent as ReactMouseEvent,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type {
  Connection,
  OnConnectEnd,
  OnConnectStart,
  ReactFlowInstance,
} from "@xyflow/react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import type { ContextMenuState, CreateMenuState } from "../CanvasContextMenus";
import type { GraphSnapshot } from "../../../lib/history";
import { validateConnection } from "../../../lib/graph";
import { resolveGroupMembership } from "../../../lib/groups";

type UseCanvasPointerHandlersOptions = {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>;
  nodesRef: MutableRefObject<CanvasNode[]>;
  edgesRef: MutableRefObject<CanvasEdge[]>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  beginGesture: () => void;
  endGesture: (snapshot: GraphSnapshot) => void;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  setAppearanceOpen: Dispatch<SetStateAction<boolean>>;
  setHoveredNodeId: Dispatch<SetStateAction<string | null>>;
  setIsDragging: Dispatch<SetStateAction<boolean>>;
  isDragging: boolean;
  multiSelectMode: boolean;
  toast: (message: string, tone?: "success" | "error" | "info") => void;
};

/**
 * Pointer-driven canvas interactions: node drag lifecycle, hover timers,
 * node/edge/selection/pane context menus, double-click creation,
 * drag-to-connect gestures and the marquee-right-click guard.
 */
export function useCanvasPointerHandlers({
  reactFlow,
  nodesRef,
  edgesRef,
  setNodes,
  setEdges,
  beginGesture,
  endGesture,
  setContextMenu,
  setCreateMenu,
  setAppearanceOpen,
  setHoveredNodeId,
  setIsDragging,
  isDragging,
  multiSelectMode,
  toast,
}: UseCanvasPointerHandlersOptions) {
  const dragIdsRef = useRef<Set<string>>(new Set());
  const hoverTimerRef = useRef<number | null>(null);
  const toolbarHoverRef = useRef(false);
  const connectStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(
    () => () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    },
    [],
  );

  const handleNodeDragStart = useCallback(
    (_event: MouseEvent | TouchEvent, node: CanvasNode) => {
      beginGesture();
      setIsDragging(true);
      const selected = new Set(nodesRef.current.filter((item) => item.selected).map((item) => item.id));
      if (!selected.has(node.id)) selected.add(node.id);
      dragIdsRef.current = selected;
      setContextMenu(null);
      setCreateMenu(null);
      setHoveredNodeId(null);
    },
    [beginGesture],
  );

  const handleNodeDragStop = useCallback(() => {
    setIsDragging(false);
    const movedIds = dragIdsRef.current;
    dragIdsRef.current = new Set();
    const currentNodes = nodesRef.current;
    const resolved = movedIds.size ? resolveGroupMembership(movedIds, currentNodes) : currentNodes;
    if (resolved !== currentNodes) setNodes(resolved);
    endGesture({ nodes: resolved, edges: edgesRef.current });
  }, [endGesture]);

  const handleNodeMouseLeave = useCallback((nodeId: string) => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      if (toolbarHoverRef.current) return;
      setHoveredNodeId((current) => (current === nodeId ? null : current));
    }, 160);
  }, []);

  const handleNodeMouseEnter = useCallback((nodeId: string) => {
    if (isDragging) return;
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    setHoveredNodeId(nodeId);
  }, [isDragging]);

  const handleNodeContextMenu = useCallback((event: ReactMouseEvent, node: CanvasNode) => {
    const target = event.target instanceof Element ? event.target : null;
    const selectedCount = nodesRef.current.filter((item) => item.selected).length;
    const nodeSelected = nodesRef.current.some((item) => item.id === node.id && item.selected);
    if (
      target?.closest(
        "input, textarea, select, [contenteditable='true'], [data-canvas-text-result], [data-canvas-video-result]",
      ) &&
      !(nodeSelected && selectedCount > 1)
    ) {
      // Text fields, generated text results and video results keep the browser's native
      // context menu (copy / paste / save video / picture-in-picture). When multiple
      // nodes are box-selected, right-click on a selected node opens the canvas node
      // menu for the selection instead.
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setCreateMenu(null);
    setAppearanceOpen(false);
    setNodes((current) => {
      const isSelected = current.some((item) => item.id === node.id && item.selected);
      if (isSelected) return current;
      return current.map((item) => ({ ...item, selected: item.id === node.id }));
    });
    setEdges((current) =>
      current.some((edge) => edge.selected)
        ? current.map((edge) => ({ ...edge, selected: false }))
        : current,
    );
    setContextMenu({ type: "node", x: event.clientX, y: event.clientY, nodeId: node.id });
  }, []);

  const handleEdgeContextMenu = useCallback((event: ReactMouseEvent, edge: CanvasEdge) => {
    event.preventDefault();
    event.stopPropagation();
    setCreateMenu(null);
    setAppearanceOpen(false);
    setEdges((current) => current.map((item) => ({ ...item, selected: item.id === edge.id })));
    setNodes((current) =>
      current.some((node) => node.selected)
        ? current.map((node) => ({ ...node, selected: false }))
        : current,
    );
    setContextMenu({ type: "edge", x: event.clientX, y: event.clientY, edgeId: edge.id });
  }, []);

  const handleCanvasContextMenuCapture = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const selectionActive =
      (event.buttons & 1) === 1 || Boolean(target?.closest(".react-flow__selection"));
    if (selectionActive) {
      // Right-clicking while dragging a marquee selection must not open a browser or
      // canvas context menu, nor interrupt the ongoing box selection. The pane keeps
      // its `.selection` tool class after the drag ends, so only the live selection
      // rectangle / held primary button counts as an active drag.
      event.preventDefault();
      event.stopPropagation();
      setContextMenu(null);
      setCreateMenu(null);
      return;
    }
    // Keep the browser context menu only where native actions make sense
    // (copy / paste / spellcheck in inputs, editable text and generated text results;
    // save video / picture-in-picture in video results).
    // Everything else inside the canvas shell—selection overlay, group container,
    // toolbars and non-input panel areas—must never fall back to the browser menu.
    if (
      !target ||
      target.closest(
        "input, textarea, select, [contenteditable='true'], [data-canvas-text-result], [data-canvas-video-result], [role='dialog'], [aria-modal='true']",
      )
    ) {
      return;
    }
    event.preventDefault();
  }, []);

  const handleSelectionContextMenu = useCallback(
    (event: ReactMouseEvent, selected: Array<{ id: string }>) => {
      event.preventDefault();
      event.stopPropagation();
      setCreateMenu(null);
      setAppearanceOpen(false);
      if (selected.length > 1) {
        setContextMenu({
          type: "selection",
          x: event.clientX,
          y: event.clientY,
          count: selected.length,
        });
        return;
      }
      const only = selected[0];
      if (!only || !nodesRef.current.some((node) => node.id === only.id)) {
        setContextMenu(null);
        return;
      }
      // Box-selecting a single node, or grouping a box selection, leaves React Flow's
      // nodes-selection overlay wrapped around one selected node (e.g. the new group).
      // Right-clicking that overlay must open the single node/group menu, not the
      // browser menu.
      setNodes((current) => {
        const onlySelected =
          current.some((node) => node.id === only.id && node.selected) &&
          current.every((node) => node.id === only.id || !node.selected);
        if (onlySelected) return current;
        return current.map((node) => ({ ...node, selected: node.id === only.id }));
      });
      setEdges((current) =>
        current.some((edge) => edge.selected)
          ? current.map((edge) => ({ ...edge, selected: false }))
          : current,
      );
      setContextMenu({
        type: "node",
        x: event.clientX,
        y: event.clientY,
        nodeId: only.id,
      });
    },
    [],
  );

  const handleWrapperDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (multiSelectMode) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest(
          ".react-flow__node, .react-flow__edge, .react-flow__panel, [role='menu'], [data-node-panel], [data-node-toolbar], button, input, textarea, select, a",
        )
      ) {
        return;
      }
      if (!target.closest(".react-flow__pane")) return;
      const flow = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      setContextMenu(null);
      setAppearanceOpen(false);
      setCreateMenu({ x: event.clientX, y: event.clientY, flow });
    },
    [multiSelectMode, reactFlow],
  );

  const handlePaneContextMenu = useCallback((event: ReactMouseEvent | MouseEvent) => {
    event.preventDefault();
    setCreateMenu(null);
    setAppearanceOpen(false);
    const flow = reactFlow.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    setContextMenu({ type: "pane", x: event.clientX, y: event.clientY, flow });
  }, [reactFlow]);

  const handleConnectStart: OnConnectStart = useCallback((event) => {
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    if (!point) return;
    connectStartRef.current = {
      x: "clientX" in point ? point.clientX : 0,
      y: "clientY" in point ? point.clientY : 0,
    };
  }, []);

  const handleConnectEnd: OnConnectEnd = useCallback((event, connectionState) => {
    const start = connectStartRef.current;
    connectStartRef.current = null;
    if (connectionState.toNode) {
      if (
        connectionState.isValid === false &&
        connectionState.fromNode &&
        connectionState.fromHandle
      ) {
        const fromNode = connectionState.fromNode;
        const toNode = connectionState.toNode;
        const fromHandle = connectionState.fromHandle;
        const toHandle = connectionState.toHandle;
        const forward = fromHandle.type === "source";
        const candidate: Connection = forward
          ? {
              source: fromNode.id,
              target: toNode.id,
              sourceHandle: fromHandle.id ?? null,
              targetHandle: toHandle?.id ?? null,
            }
          : {
              source: toNode.id,
              target: fromNode.id,
              sourceHandle: toHandle?.id ?? null,
              targetHandle: fromHandle.id ?? null,
            };
        const check = validateConnection(nodesRef.current, edgesRef.current, candidate);
        if (!check.ok && check.reason) toast(check.reason, "info");
      }
      return;
    }
    const fromNode = connectionState.fromNode;
    if (!fromNode) return;
    const sourceNode = nodesRef.current.find((node) => node.id === fromNode.id);
    if (!sourceNode) return;
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    if (!point) return;
    const clientX = "clientX" in point ? point.clientX : 0;
    const clientY = "clientY" in point ? point.clientY : 0;
    if (start && Math.hypot(clientX - start.x, clientY - start.y) < 6) return;
    const flow = reactFlow.screenToFlowPosition({ x: clientX, y: clientY });
    setContextMenu(null);
    if (connectionState.fromHandle?.type === "target") {
      if (sourceNode.type === "note" || sourceNode.type === "group") return;
      setCreateMenu({ x: clientX, y: clientY, flow, targetNodeId: sourceNode.id });
      return;
    }
    if (sourceNode.type === "video") return;
    setCreateMenu({ x: clientX, y: clientY, flow, sourceNodeId: sourceNode.id });
  }, [reactFlow, toast]);

  return {
    dragIdsRef,
    hoverTimerRef,
    toolbarHoverRef,
    connectStartRef,
    handleNodeDragStart,
    handleNodeDragStop,
    handleNodeMouseEnter,
    handleNodeMouseLeave,
    handleNodeContextMenu,
    handleEdgeContextMenu,
    handleCanvasContextMenuCapture,
    handleSelectionContextMenu,
    handleWrapperDoubleClick,
    handlePaneContextMenu,
    handleConnectStart,
    handleConnectEnd,
  };
}