import { memo, type ComponentProps } from "react";
import { CanvasSidePanelHost } from "./CanvasSidePanelHost";
import { CanvasTopBar } from "./chrome/CanvasTopBar";
import { CanvasToolPalette } from "./chrome/CanvasToolPalette";

/**
 * Canvas chrome: top bar + left tool palette rendered inside the canvas surface.
 */
function CanvasEditorChromeImpl({
  topBar,
  palette,
}: {
  topBar: ComponentProps<typeof CanvasTopBar>;
  palette: ComponentProps<typeof CanvasToolPalette>;
}) {
  return (
    <>
      <CanvasTopBar {...topBar} />
      <CanvasToolPalette {...palette} />
    </>
  );
}

export const CanvasEditorChrome = memo(CanvasEditorChromeImpl);

/**
 * Side panel slot rendered as a sibling of the canvas surface.
 */
function CanvasEditorSidePanelSlotImpl({
  sidePanel,
}: {
  sidePanel: ComponentProps<typeof CanvasSidePanelHost>;
}) {
  return <CanvasSidePanelHost {...sidePanel} />;
}

export const CanvasEditorSidePanelSlot = memo(CanvasEditorSidePanelSlotImpl);
