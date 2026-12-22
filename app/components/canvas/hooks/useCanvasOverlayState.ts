import { useCallback, useEffect, useState } from "react";
import type { CanvasNode, LightboxPayload } from "../../../lib/types";
import type { ContextMenuState, CreateMenuState } from "../CanvasContextMenus";

/**
 * Owns the canvas editor's transient UI state: context/create menus, modals,
 * appearance popover, side panel and minimap visibility. Also keeps node-scoped
 * overlays in sync when their target node disappears.
 */
export function useCanvasOverlayState(nodes: CanvasNode[]) {
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [createMenu, setCreateMenu] = useState<CreateMenuState | null>(null);
  const [lightbox, setLightbox] = useState<LightboxPayload | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [infoNodeId, setInfoNodeId] = useState<string | null>(null);
  const [previewNodeId, setPreviewNodeId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const openLightbox = useCallback(
    (payload: LightboxPayload) => setLightbox(payload),
    [],
  );
  const closeLightbox = useCallback(() => setLightbox(null), []);

  const closeTransientOverlays = useCallback(() => {
    setContextMenu(null);
    setCreateMenu(null);
    setAppearanceOpen(false);
  }, []);

  // Close the appearance popover when clicking outside of it.
  useEffect(() => {
    if (!appearanceOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (
        target.closest("[data-canvas-appearance]") ||
        target.closest("[data-appearance-toggle]")
      )
        return;
      setAppearanceOpen(false);
    };
    window.addEventListener("pointerdown", handlePointerDown, true);
    return () =>
      window.removeEventListener("pointerdown", handlePointerDown, true);
  }, [appearanceOpen]);

  useEffect(() => {
    if (infoNodeId && !nodes.some((node) => node.id === infoNodeId)) {
      setInfoNodeId(null);
    }
    if (previewNodeId && !nodes.some((node) => node.id === previewNodeId)) {
      setPreviewNodeId(null);
    }
  }, [infoNodeId, previewNodeId, nodes]);

  return {
    contextMenu,
    setContextMenu,
    createMenu,
    setCreateMenu,
    lightbox,
    openLightbox,
    closeLightbox,
    helpOpen,
    setHelpOpen,
    showMiniMap,
    setShowMiniMap,
    appearanceOpen,
    setAppearanceOpen,
    sidePanelOpen,
    setSidePanelOpen,
    infoNodeId,
    setInfoNodeId,
    previewNodeId,
    setPreviewNodeId,
    confirmClearOpen,
    setConfirmClearOpen,
    closeTransientOverlays,
  };
}
