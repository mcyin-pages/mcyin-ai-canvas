import { useMemo } from "react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import {
  canGroupSelectedNodes,
  getGroupId,
  nodeBounds,
} from "../../../lib/groups";

type ToolbarViewModelOptions = {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  tool: "select" | "pan";
  spaceHeld: boolean;
  ctrlHeld: boolean;
  multiSelectMode: boolean;
  isNarrowScreen: boolean;
  isDragging: boolean;
  infoNodeId: string | null;
};

/** Derives selection, selection bounds and group availability for the editor view. */
export function useCanvasToolbarViewModel({
  nodes,
  edges,
  tool,
  spaceHeld,
  ctrlHeld,
  multiSelectMode,
  isNarrowScreen,
  isDragging,
  infoNodeId,
}: ToolbarViewModelOptions) {
  const selectedNodes = useMemo(
    () => nodes.filter((node) => node.selected),
    [nodes],
  );
  const selectedKey = selectedNodes.map((node) => node.id).join("\u0000");
  const selectedIds = useMemo(
    () => new Set(selectedKey ? selectedKey.split("\u0000") : []),
    [selectedKey],
  );

  const effectiveTool = isNarrowScreen
    ? "pan"
    : multiSelectMode
      ? "pan"
      : spaceHeld || ctrlHeld
        ? tool === "select"
          ? "pan"
          : "select"
        : tool;

  const singleSelected = selectedNodes.length === 1 ? selectedNodes[0] : null;

  const selectionAnchor = useMemo(() => {
    if (selectedNodes.length < 2 || isDragging) return null;
    const bounds = nodeBounds(selectedNodes);
    return {
      x: (bounds.left + bounds.right) / 2,
      y: bounds.top,
    };
  }, [isDragging, selectedNodes]);

  const infoNode = infoNodeId
    ? (nodes.find((node) => node.id === infoNodeId) ?? null)
    : null;
  const canGroup = canGroupSelectedNodes(selectedIds, nodes);
  const canUngroup = selectedNodes.some(
    (node) => node.type === "group" || Boolean(getGroupId(node)),
  );
  const hasDeletableSelection =
    selectedNodes.length > 0 || edges.some((edge) => edge.selected);

  return {
    selectedNodes,
    selectedIds,
    effectiveTool,
    singleSelected,
    selectionAnchor,
    infoNode,
    canGroup,
    canUngroup,
    hasDeletableSelection,
  };
}
