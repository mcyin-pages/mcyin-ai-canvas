import type { ComponentProps } from "react";
import { useViewportStore } from "@xyflow/react";
import { CanvasViewControls } from "./CanvasViewControls";

export function ConnectedCanvasViewControls({
  onZoomOut,
  onZoomReset,
  onZoomIn,
  onZoomChange,
  onFitView,
  showMiniMap,
  onToggleMiniMap,
  onOpenHelp,
}: Omit<ComponentProps<typeof CanvasViewControls>, "zoomPercent">) {
  // Select only the zoom scalar so panning (x/y changes) does not re-render controls.
  const zoom = useViewportStore((state) => state.transform[2]);
  return (
    <CanvasViewControls
      zoomPercent={Math.round(zoom * 100)}
      onZoomOut={onZoomOut}
      onZoomReset={onZoomReset}
      onZoomIn={onZoomIn}
      onZoomChange={onZoomChange}
      onFitView={onFitView}
      showMiniMap={showMiniMap}
      onToggleMiniMap={onToggleMiniMap}
      onOpenHelp={onOpenHelp}
    />
  );
}
