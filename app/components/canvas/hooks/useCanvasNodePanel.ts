import { useCallback, useMemo, useState } from "react";
import type { CanvasNode } from "../../../lib/types";

/**
 * Owns mobile node configuration panel visibility: which node's panel is
 * visible and when it is temporarily suppressed by touch gestures/menus.
 */
export function useCanvasNodePanel({
  nodes,
  isNarrowScreen,
  isDragging,
  multiSelectMode,
}: {
  nodes: CanvasNode[];
  isNarrowScreen: boolean;
  isDragging: boolean;
  multiSelectMode: boolean;
}) {
  const [suppressedPanelNodeId, setSuppressedPanelNodeId] = useState<
    string | null
  >(null);

  const suppressPanelNode = useCallback(
    (nodeId: string) => {
      if (!isNarrowScreen) return;
      setSuppressedPanelNodeId(nodeId);
    },
    [isNarrowScreen],
  );

  const clearPanelSuppression = useCallback(
    () => setSuppressedPanelNodeId(null),
    [],
  );

  const panelNodeId = useMemo(() => {
    // Phone drags select nodes while moving them; never pop the full-screen
    // configuration sheet during a drag.
    if (isNarrowScreen && isDragging) return null;
    // In touch multi-select mode tapping nodes toggles selection only — never
    // pop the configuration drawer mid-selection.
    if (multiSelectMode) return null;
    let node: CanvasNode | null = null;
    for (const candidate of nodes) {
      if (!candidate.selected) continue;
      if (node) return null;
      node = candidate;
    }
    if (!node) return null;
    if (isNarrowScreen && suppressedPanelNodeId === node.id) return null;
    return node.type === "text" ||
      node.type === "image" ||
      node.type === "video"
      ? node.id
      : null;
  }, [
    isDragging,
    isNarrowScreen,
    multiSelectMode,
    nodes,
    suppressedPanelNodeId,
  ]);

  return {
    panelNodeId,
    suppressPanelNode,
    clearPanelSuppression,
  };
}
