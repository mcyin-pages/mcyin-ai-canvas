import { useViewportStore } from "@xyflow/react";
import { SelectionToolbar } from "../SelectionToolbar";
import type {
  CanvasToolbarAnchor,
  CanvasToolbarLayersProps,
} from "../CanvasToolbarTypes";

export function ViewportSelectionToolbar({
  selectionAnchor,
  selectedCount,
  multiSelectMode,
  canGroup,
  canUngroup,
  actions,
}: Pick<
  CanvasToolbarLayersProps,
  "selectedCount" | "multiSelectMode" | "canGroup" | "canUngroup" | "actions"
> & { selectionAnchor: NonNullable<CanvasToolbarAnchor> }) {
  // Mounted only while a multi-selection toolbar is visible.
  const [x, y, zoom] = useViewportStore((state) => state.transform);
  const left = x + selectionAnchor.x * zoom;
  const top = y + selectionAnchor.y * zoom - 14;

  return (
    <SelectionToolbar
      count={selectedCount}
      left={left}
      top={top}
      minTop={multiSelectMode ? 118 : 68}
      canGroup={canGroup}
      canUngroup={canUngroup}
      onGroup={actions.onGroup}
      onUngroup={actions.onUngroup}
      onCopy={actions.onCopySelection}
      onDelete={actions.onDeleteSelection}
    />
  );
}
