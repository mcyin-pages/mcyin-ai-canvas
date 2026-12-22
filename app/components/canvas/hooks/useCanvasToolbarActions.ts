import { useMemo, type Dispatch, type SetStateAction } from "react";
import type { ReactFlowInstance } from "@xyflow/react";
import type { CanvasCommandsValue } from "../CanvasActionsContext";
import type { CanvasToolbarActions } from "../CanvasToolbarTypes";
import type {
  CanvasEdge,
  CanvasNode,
  LightboxPayload,
  ProjectSettings,
} from "../../../lib/types";
import { downloadUrl } from "../../../lib/utils";
import { useToast } from "../../../context/ToastContext";

type PaddingValue = `${number}px` | `${number}%`;
type FitPadding = {
  top: PaddingValue;
  right: PaddingValue;
  bottom: PaddingValue;
  left: PaddingValue;
};

type UseCanvasToolbarActionsOptions = {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>;
  fitPadding: FitPadding;
  toggleMultiSelectMode: () => void;
  setMultiSelectMode: Dispatch<SetStateAction<boolean>>;
  setTool: Dispatch<SetStateAction<"select" | "pan">>;
  undo: () => void;
  redo: () => void;
  focusNode: CanvasCommandsValue["focusNode"];
  singleSelectedId: string | null;
  groupSelection: () => void;
  ungroupSelection: (idsArg?: string[]) => void;
  deleteSelection: () => void;
  tidyCanvas: () => void;
  setAppearanceOpen: Dispatch<SetStateAction<boolean>>;
  updateSettings: (patch: Partial<ProjectSettings>) => void;
  setConfirmClearOpen: Dispatch<SetStateAction<boolean>>;
  setShowMiniMap: Dispatch<SetStateAction<boolean>>;
  setHelpOpen: Dispatch<SetStateAction<boolean>>;
  selectAll: () => void;
  clearSelection: CanvasCommandsValue["clearSelection"];
  toolbarHoverRef: { current: boolean };
  hoverTimerRef: { current: number | null };
  setHoveredNodeId: Dispatch<SetStateAction<string | null>>;
  selectedIds: Set<string>;
  openNodeInfo: (id: string) => void;
  openLightbox: (payload: LightboxPayload) => void;
  retryNode: CanvasCommandsValue["retryNode"];
  duplicateNode: CanvasCommandsValue["duplicateNode"];
  deleteNode: CanvasCommandsValue["deleteNode"];
  copySelection: () => Promise<void>;
};

/** Builds the toolbar/view-control action bundle handed to CanvasToolbarLayers. */
export function useCanvasToolbarActions({
  reactFlow,
  fitPadding,
  toggleMultiSelectMode,
  setMultiSelectMode,
  setTool,
  undo,
  redo,
  focusNode,
  singleSelectedId,
  groupSelection,
  ungroupSelection,
  deleteSelection,
  tidyCanvas,
  setAppearanceOpen,
  updateSettings,
  setConfirmClearOpen,
  setShowMiniMap,
  setHelpOpen,
  selectAll,
  clearSelection,
  toolbarHoverRef,
  hoverTimerRef,
  setHoveredNodeId,
  selectedIds,
  openNodeInfo,
  openLightbox,
  retryNode,
  duplicateNode,
  deleteNode,
  copySelection,
}: UseCanvasToolbarActionsOptions): CanvasToolbarActions {
  const { toast } = useToast();
  return useMemo<CanvasToolbarActions>(
    () => ({
      onToggleMultiSelectMode: toggleMultiSelectMode,
      onToggleTool: () => {
        setMultiSelectMode(false);
        setTool((current) => (current === "select" ? "pan" : "select"));
      },
      onUndo: undo,
      onRedo: redo,
      onFocusSelected: () => {
        if (singleSelectedId) focusNode(singleSelectedId);
      },
      onGroup: groupSelection,
      onUngroup: () => ungroupSelection(),
      onDeleteSelection: deleteSelection,
      onTidy: tidyCanvas,
      onToggleAppearance: () => setAppearanceOpen((value) => !value),
      onUpdateSettings: updateSettings,
      onRequestClearCanvas: () => {
        setAppearanceOpen(false);
        setConfirmClearOpen(true);
      },
      onZoomOut: () => void reactFlow.zoomOut({ duration: 160 }),
      onZoomReset: () => void reactFlow.zoomTo(1, { duration: 200 }),
      onZoomIn: () => void reactFlow.zoomIn({ duration: 160 }),
      onZoomChange: (percent) =>
        void reactFlow.zoomTo(percent / 100, { duration: 0 }),
      onFitView: () =>
        void reactFlow.fitView({
          padding: fitPadding,
          duration: 300,
          maxZoom: 1,
        }),
      onToggleMiniMap: () => setShowMiniMap((value) => !value),
      onOpenHelp: () => setHelpOpen(true),
      onSelectAll: selectAll,
      onClearSelection: clearSelection,
      onDoneMultiSelect: () => setMultiSelectMode(false),
      onToolbarEnter: (nodeId) => {
        toolbarHoverRef.current = true;
        if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
        setHoveredNodeId(nodeId);
      },
      onToolbarLeave: (nodeId) => {
        toolbarHoverRef.current = false;
        setHoveredNodeId((current) =>
          current === nodeId && !selectedIds.has(nodeId) ? null : current,
        );
      },
      onOpenInfo: openNodeInfo,
      onDownloadMedia: (media) => {
        void downloadUrl(media.url, media.filename)
          .then((result) => {
            toast(
              result === "downloaded"
                ? "媒体下载已完成。"
                : "无法直接下载远端媒体，已打开原始地址；这不代表文件已保存到本地。",
              result === "downloaded" ? "success" : "info",
            );
          })
          .catch(() => toast("下载已取消。", "info"));
      },
      onViewMedia: (media) =>
        openLightbox({ type: media.type, url: media.url, title: media.title }),
      onRetryNode: (id) => void retryNode(id),
      onDuplicateNode: duplicateNode,
      onDeleteNode: deleteNode,
      onFocusNode: focusNode,
      onUngroupNodes: (ids) => ungroupSelection(ids),
      onCopySelection: () => void copySelection(),
    }),
    [
      reactFlow,
      fitPadding,
      toggleMultiSelectMode,
      setMultiSelectMode,
      setTool,
      undo,
      redo,
      focusNode,
      singleSelectedId,
      groupSelection,
      ungroupSelection,
      deleteSelection,
      tidyCanvas,
      setAppearanceOpen,
      updateSettings,
      setConfirmClearOpen,
      setShowMiniMap,
      setHelpOpen,
      selectAll,
      clearSelection,
      toolbarHoverRef,
      hoverTimerRef,
      setHoveredNodeId,
      selectedIds,
      openNodeInfo,
      openLightbox,
      retryNode,
      duplicateNode,
      deleteNode,
      copySelection,
      toast,
    ],
  );
}
