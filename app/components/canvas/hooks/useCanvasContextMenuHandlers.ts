import {
  useCallback,
  type Dispatch,
  type MouseEvent as ReactMouseEvent,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type { ReactFlowInstance } from "@xyflow/react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import type { ContextMenuState, CreateMenuState } from "../CanvasContextMenus";

type UseCanvasContextMenuHandlersOptions = {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>;
  nodesRef: MutableRefObject<CanvasNode[]>;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  setAppearanceOpen: Dispatch<SetStateAction<boolean>>;
  multiSelectMode: boolean;
  suppressPanelNode: (nodeId: string) => void;
};

/**
 * Context-menu handling: node/edge/selection/pane menus, native-menu guards
 * (including marquee right-click) and double-click node creation menu.
 */
export function useCanvasContextMenuHandlers({
  reactFlow,
  nodesRef,
  setNodes,
  setEdges,
  setContextMenu,
  setCreateMenu,
  setAppearanceOpen,
  multiSelectMode,
  suppressPanelNode,
}: UseCanvasContextMenuHandlersOptions) {
  const handleNodeContextMenu = useCallback(
    (event: ReactMouseEvent, node: CanvasNode) => {
      const target = event.target instanceof Element ? event.target : null;
      const selectedCount = nodesRef.current.filter(
        (item) => item.selected,
      ).length;
      const nodeSelected = nodesRef.current.some(
        (item) => item.id === node.id && item.selected,
      );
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
        const isSelected = current.some(
          (item) => item.id === node.id && item.selected,
        );
        if (isSelected) return current;
        return current.map((item) => ({
          ...item,
          selected: item.id === node.id,
        }));
      });
      setEdges((current) =>
        current.some((edge) => edge.selected)
          ? current.map((edge) => ({ ...edge, selected: false }))
          : current,
      );
      // On phones a long-press opens this menu; keep the node configuration
      // bottom sheet closed for the same node so the two popups never stack.
      suppressPanelNode(node.id);
      setContextMenu({
        type: "node",
        x: event.clientX,
        y: event.clientY,
        nodeId: node.id,
      });
    },
    [suppressPanelNode],
  );

  const handleEdgeContextMenu = useCallback(
    (event: ReactMouseEvent, edge: CanvasEdge) => {
      event.preventDefault();
      event.stopPropagation();
      setCreateMenu(null);
      setAppearanceOpen(false);
      setEdges((current) =>
        current.map((item) => ({ ...item, selected: item.id === edge.id })),
      );
      setNodes((current) =>
        current.some((node) => node.selected)
          ? current.map((node) => ({ ...node, selected: false }))
          : current,
      );
      setContextMenu({
        type: "edge",
        x: event.clientX,
        y: event.clientY,
        edgeId: edge.id,
      });
    },
    [],
  );

  const handleCanvasContextMenuCapture = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const target = event.target instanceof Element ? event.target : null;
      const selectionActive =
        (event.buttons & 1) === 1 ||
        Boolean(target?.closest(".react-flow__selection"));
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
    },
    [],
  );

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
        return current.map((node) => ({
          ...node,
          selected: node.id === only.id,
        }));
      });
      setEdges((current) =>
        current.some((edge) => edge.selected)
          ? current.map((edge) => ({ ...edge, selected: false }))
          : current,
      );
      suppressPanelNode(only.id);
      setContextMenu({
        type: "node",
        x: event.clientX,
        y: event.clientY,
        nodeId: only.id,
      });
    },
    [suppressPanelNode],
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
      const flow = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      setContextMenu(null);
      setAppearanceOpen(false);
      setCreateMenu({ x: event.clientX, y: event.clientY, flow });
    },
    [multiSelectMode, reactFlow],
  );

  const handlePaneContextMenu = useCallback(
    (event: ReactMouseEvent | MouseEvent) => {
      event.preventDefault();
      setCreateMenu(null);
      setAppearanceOpen(false);
      const flow = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      setContextMenu({
        type: "pane",
        x: event.clientX,
        y: event.clientY,
        flow,
      });
    },
    [reactFlow],
  );

  return {
    handleNodeContextMenu,
    handleEdgeContextMenu,
    handleCanvasContextMenuCapture,
    handleSelectionContextMenu,
    handleWrapperDoubleClick,
    handlePaneContextMenu,
  };
}
