import type { CanvasTheme, ProjectSettings } from "../../lib/types";

export type CanvasToolbarMedia = {
  type: "image" | "video";
  url: string;
  title: string;
  filename: string;
} | null;

/** World-space anchor converted to screen coordinates inside the viewport-aware leaf. */
export type CanvasToolbarAnchor = { x: number; y: number } | null;

export type CanvasToolbarActions = {
  onToggleMultiSelectMode: () => void;
  onToggleTool: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onFocusSelected: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onDeleteSelection: () => void;
  onTidy: () => void;
  onToggleAppearance: () => void;
  onUpdateSettings: (patch: Partial<ProjectSettings>) => void;
  onRequestClearCanvas: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onZoomIn: () => void;
  onZoomChange: (percent: number) => void;
  onFitView: () => void;
  onToggleMiniMap: () => void;
  onOpenHelp: () => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onDoneMultiSelect: () => void;
  onToolbarEnter: (nodeId: string) => void;
  onToolbarLeave: (nodeId: string) => void;
  onOpenInfo: (id: string) => void;
  onDownloadMedia: (media: NonNullable<CanvasToolbarMedia>) => void;
  onViewMedia: (media: NonNullable<CanvasToolbarMedia>) => void;
  onRetryNode: (id: string) => void;
  onDuplicateNode: (id: string) => void;
  onDeleteNode: (id: string) => void;
  onFocusNode: (id: string) => void;
  onUngroupNodes: (ids: string[]) => void;
  onCopySelection: () => void;
};

export type CanvasToolbarLayersProps = {
  isNarrowScreen: boolean;
  isDragging: boolean;
  multiSelectMode: boolean;
  tool: "select" | "pan";
  effectiveTool: "select" | "pan";
  canUndo: boolean;
  canRedo: boolean;
  hasSingleSelected: boolean;
  singleSelectedId: string | null;
  canGroup: boolean;
  canUngroup: boolean;
  hasDeletableSelection: boolean;
  appearanceOpen: boolean;
  settings: Required<ProjectSettings>;
  theme: CanvasTheme;
  showMiniMap: boolean;
  selectedCount: number;
  totalCount: number;
  selectionAnchor: CanvasToolbarAnchor;
  actions: CanvasToolbarActions;
};
