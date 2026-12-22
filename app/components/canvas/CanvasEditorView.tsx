import type { ComponentProps } from "react";
import {
  CanvasCommandsContext,
  CanvasGraphContext,
  CanvasPanelContext,
  CanvasSettingsContext,
  type CanvasCommandsValue,
  type CanvasGraphContextValue,
} from "./CanvasActionsContext";
import {
  CanvasHoverContext,
  type CanvasHoverContextValue,
} from "./CanvasHoverContext";
import {
  CanvasEditorChrome,
  CanvasEditorSidePanelSlot,
} from "./CanvasEditorChrome";
import { CanvasEditorFlowLayer } from "./CanvasEditorFlowLayer";
import { CanvasEditorOverlays } from "./CanvasEditorOverlays";
import type { CanvasEdge, CanvasNode, ProjectSettings } from "../../lib/types";

type CanvasEditorViewProps = {
  commandsValue: CanvasCommandsValue;
  settings: Required<ProjectSettings>;
  panelNodeId: string | null;
  graphValue: CanvasGraphContextValue;
  wrapperRef: ComponentProps<"div">["ref"];
  hoverContext: CanvasHoverContextValue;
  effectiveTool: "select" | "pan";
  onContextMenuCapture: ComponentProps<"div">["onContextMenuCapture"];
  onDragOver: ComponentProps<"div">["onDragOver"];
  onDrop: ComponentProps<"div">["onDrop"];
  onDoubleClick: ComponentProps<"div">["onDoubleClick"];
  onPointerDownCapture: ComponentProps<"div">["onPointerDownCapture"];
  onPointerUpCapture: ComponentProps<"div">["onPointerUpCapture"];
  onClickCapture: ComponentProps<"div">["onClickCapture"];
  sidePanel: ComponentProps<typeof CanvasEditorSidePanelSlot>["sidePanel"];
  chrome: ComponentProps<typeof CanvasEditorChrome>;
  flowLayer: ComponentProps<typeof CanvasEditorFlowLayer>;
  overlays: ComponentProps<typeof CanvasEditorOverlays>;
};

/**
 * Presentational canvas shell: context providers plus the side panel, chrome,
 * React Flow layer and overlays. Editor state orchestration stays in CanvasEditor.
 */
export function CanvasEditorView({
  commandsValue,
  settings,
  panelNodeId,
  graphValue,
  wrapperRef,
  hoverContext,
  effectiveTool,
  onContextMenuCapture,
  onDragOver,
  onDrop,
  onDoubleClick,
  onPointerDownCapture,
  onPointerUpCapture,
  onClickCapture,
  sidePanel,
  chrome,
  flowLayer,
  overlays,
}: CanvasEditorViewProps) {
  return (
    <CanvasHoverContext.Provider value={hoverContext}>
      <CanvasCommandsContext.Provider value={commandsValue}>
        <CanvasSettingsContext.Provider value={settings}>
          <CanvasPanelContext.Provider value={panelNodeId}>
            <CanvasGraphContext.Provider value={graphValue}>
              <div
                className="canvas-shell flex h-dvh w-screen overflow-hidden"
                data-testid="canvas-page"
                onContextMenuCapture={onContextMenuCapture}
              >
                <CanvasEditorSidePanelSlot sidePanel={sidePanel} />

                <div
                  ref={wrapperRef}
                  className={`relative min-w-0 flex-1 overflow-hidden ${
                    effectiveTool === "pan"
                      ? "canvas-tool-pan"
                      : "canvas-tool-select"
                  }`}
                  onDragOver={onDragOver}
                  onDrop={onDrop}
                  onDoubleClick={onDoubleClick}
                  onPointerDownCapture={onPointerDownCapture}
                  onPointerUpCapture={onPointerUpCapture}
                  onClickCapture={onClickCapture}
                  data-testid="canvas-surface"
                >
                  <CanvasEditorChrome {...chrome} />
                  <CanvasEditorFlowLayer {...flowLayer} />
                  <CanvasEditorOverlays {...overlays} />
                </div>
              </div>
            </CanvasGraphContext.Provider>
          </CanvasPanelContext.Provider>
        </CanvasSettingsContext.Provider>
      </CanvasCommandsContext.Provider>
    </CanvasHoverContext.Provider>
  );
}
