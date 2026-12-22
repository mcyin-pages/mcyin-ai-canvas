import type { ComponentProps } from "react";
import { CanvasEmptyState } from "./CanvasOverlays";
import { CanvasFlowSurface } from "./CanvasFlowSurface";
import { CanvasToolbarLayers } from "./CanvasToolbarLayers";

type CanvasEditorFlowLayerProps = {
  flow: ComponentProps<typeof CanvasFlowSurface>;
  toolbar: ComponentProps<typeof CanvasToolbarLayers>;
  isEmpty: boolean;
  onAddNode: ComponentProps<typeof CanvasEmptyState>["onAddNode"];
};

/**
 * Canvas content layer: React Flow surface, empty-canvas helper and floating
 * toolbar/view controls stacked above the graph.
 */
export function CanvasEditorFlowLayer({
  flow,
  toolbar,
  isEmpty,
  onAddNode,
}: CanvasEditorFlowLayerProps) {
  return (
    <>
      <CanvasFlowSurface {...flow} />
      {isEmpty && <CanvasEmptyState onAddNode={onAddNode} />}
      <CanvasToolbarLayers {...toolbar} />
    </>
  );
}
