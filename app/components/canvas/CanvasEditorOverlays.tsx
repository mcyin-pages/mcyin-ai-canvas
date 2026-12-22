import type { ComponentProps } from "react";
import { CanvasContextMenus } from "./CanvasContextMenus";
import { CanvasModals } from "./CanvasOverlays";

/**
 * Overlay layer: canvas context/create menus plus modals (lightbox, help,
 * node info, request preview and clear-canvas confirmation).
 */
export function CanvasEditorOverlays({
  menus,
  modals,
}: {
  menus: ComponentProps<typeof CanvasContextMenus>;
  modals: ComponentProps<typeof CanvasModals>;
}) {
  // Fast path for the common drag/idle frames: avoid creating the menu and
  // modal subtrees at all while every overlay is closed.
  const hasOpenOverlay = Boolean(
    menus.contextMenu ||
    menus.createMenu ||
    modals.lightbox ||
    modals.helpOpen ||
    modals.infoNode ||
    modals.previewNodeId ||
    modals.confirmClearOpen,
  );
  if (!hasOpenOverlay) return null;

  return (
    <>
      <CanvasContextMenus {...menus} />
      <CanvasModals {...modals} />
    </>
  );
}
