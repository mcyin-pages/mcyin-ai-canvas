import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { XYPosition } from "@xyflow/react";
import { getErrorMessage } from "../../../lib/agnes";
import { downloadProjectJson } from "../../../lib/storage";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasTheme,
  Project,
} from "../../../lib/types";
import type { SaveState } from "../../../lib/project-save-queue";
import type { ContextMenuState, CreateMenuState } from "../CanvasContextMenus";
import type { CanvasSidePanelHost } from "../CanvasSidePanelHost";
import type { CanvasEditorChrome } from "../CanvasEditorChrome";

type SidePanelProps = ComponentProps<typeof CanvasSidePanelHost>;
type ChromeProps = ComponentProps<typeof CanvasEditorChrome>;
type ToastFn = (message: string, kind?: "success" | "error" | "info") => void;

export type UseCanvasEditorPageModelOptions = {
  sidePanelOpen: boolean;
  setSidePanelOpen: Dispatch<SetStateAction<boolean>>;
  name: string;
  setName: Dispatch<SetStateAction<string>>;
  saveState: SaveState;
  lastSavedAt: number | null;
  theme: CanvasTheme;
  setTheme: (theme: CanvasTheme) => void;
  hasKey: boolean;
  openKeyDialog: () => void;
  buildSnapshot: () => Project;
  toast: ToastFn;
  createProject: () => Promise<Project>;
  navigate: (path: string) => void;
  abortAll: () => void;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  setEdges: Dispatch<SetStateAction<CanvasEdge[]>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setCreateMenu: Dispatch<SetStateAction<CreateMenuState | null>>;
  setConfirmClearOpen: Dispatch<SetStateAction<boolean>>;
  setAppearanceOpen: Dispatch<SetStateAction<boolean>>;
  nodes: CanvasNode[];
  isNarrowScreen: boolean;
  addNode: SidePanelProps["addNode"];
  addUploadedImage: SidePanelProps["addUploadedImage"];
  focusNode: SidePanelProps["focusNode"];
  findPositionForNewNode: SidePanelProps["findPositionForNewNode"];
  onDragStart: ChromeProps["palette"]["onDragStart"];
  triggerUploadNew: (position?: XYPosition) => Promise<void>;
};

/**
 * Builds the page-level chrome and side-panel models (save status, export,
 * missing-project creation and clear-canvas) so CanvasEditor stays focused on
 * canvas state orchestration.
 */
export function useCanvasEditorPageModel({
  sidePanelOpen,
  setSidePanelOpen,
  name,
  setName,
  saveState,
  lastSavedAt,
  theme,
  setTheme,
  hasKey,
  openKeyDialog,
  buildSnapshot,
  toast,
  createProject,
  navigate,
  abortAll,
  setNodes,
  setEdges,
  setContextMenu,
  setCreateMenu,
  setConfirmClearOpen,
  setAppearanceOpen,
  nodes,
  isNarrowScreen,
  addNode,
  addUploadedImage,
  focusNode,
  findPositionForNewNode,
  onDragStart,
  triggerUploadNew,
}: UseCanvasEditorPageModelOptions) {
  const [creatingBlank, setCreatingBlank] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportControllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => exportControllerRef.current?.abort(), []);

  const saveLabel =
    saveState === "saved"
      ? "已保存"
      : saveState === "saving"
        ? "保存中…"
        : saveState === "dirty"
          ? "待保存"
          : "保存失败";
  const saveTime = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  const handleExport = useCallback(async () => {
    if (exportControllerRef.current) return;
    const controller = new AbortController();
    exportControllerRef.current = controller;
    setExporting(true);
    try {
      await downloadProjectJson(
        { ...buildSnapshot(), updatedAt: Date.now() },
        controller.signal,
      );
      if (!controller.signal.aborted)
        toast(
          "已导出项目 JSON：本地 Blob 已内嵌，远端 URL 保留引用；不包含 API Key。",
          "success",
        );
    } catch (error) {
      if (!controller.signal.aborted)
        toast(`导出失败：${getErrorMessage(error)}`, "error");
    } finally {
      if (exportControllerRef.current === controller)
        exportControllerRef.current = null;
      setExporting(false);
    }
  }, [buildSnapshot, toast]);

  const cancelExport = useCallback(() => {
    exportControllerRef.current?.abort();
    toast("已取消导出，未生成下载文件。", "info");
  }, [toast]);

  const handleCreateBlankFromMissing = useCallback(async () => {
    setCreatingBlank(true);
    try {
      const project = await createProject();
      navigate(`/canvas/${project.id}`);
    } catch (error) {
      toast(`创建画布失败：${getErrorMessage(error)}`, "error");
    } finally {
      setCreatingBlank(false);
    }
  }, [createProject, navigate, toast]);

  const clearCanvas = useCallback(() => {
    abortAll();
    setNodes([]);
    setEdges([]);
    setContextMenu(null);
    setCreateMenu(null);
    setConfirmClearOpen(false);
    setAppearanceOpen(false);
    toast("画布已清空。", "info");
  }, [
    abortAll,
    toast,
    setNodes,
    setEdges,
    setContextMenu,
    setCreateMenu,
    setConfirmClearOpen,
    setAppearanceOpen,
  ]);

  const sidePanel = useMemo<SidePanelProps>(
    () => ({
      open: sidePanelOpen,
      nodes,
      isNarrowScreen,
      onClose: () => setSidePanelOpen(false),
      addNode,
      addUploadedImage,
      focusNode,
      setNodes,
      toast,
      findPositionForNewNode,
    }),
    [
      sidePanelOpen,
      nodes,
      isNarrowScreen,
      setSidePanelOpen,
      addNode,
      addUploadedImage,
      focusNode,
      setNodes,
      toast,
      findPositionForNewNode,
    ],
  );

  const chrome = useMemo<ChromeProps>(
    () => ({
      topBar: {
        sidePanelOpen,
        onToggleSidePanel: () => setSidePanelOpen((value) => !value),
        name,
        onNameChange: setName,
        onNameBlur: () => {
          if (!name.trim()) setName("未命名画布");
        },
        saveState,
        saveLabel,
        saveTime,
        theme,
        onToggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
        onExport: exporting ? cancelExport : handleExport,
        exporting,
        hasKey,
        onOpenKeyDialog: () => openKeyDialog(),
      },
      palette: {
        onAddNode: addNode,
        onDragStart: (event, kind) => onDragStart(event, kind),
        onUpload: () => void triggerUploadNew(),
      },
    }),
    [
      sidePanelOpen,
      setSidePanelOpen,
      name,
      setName,
      saveState,
      saveLabel,
      saveTime,
      theme,
      setTheme,
      openKeyDialog,
      handleExport,
      cancelExport,
      exporting,
      hasKey,
      addNode,
      onDragStart,
      triggerUploadNew,
    ],
  );

  return {
    creatingBlank,
    handleCreateBlankFromMissing,
    clearCanvas,
    sidePanel,
    chrome,
  };
}
