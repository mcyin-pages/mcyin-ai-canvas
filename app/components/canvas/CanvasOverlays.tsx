import { lazy, Suspense } from "react";
import { Sparkles, Type } from "lucide-react";
import type { CanvasNode, LightboxPayload } from "../../lib/types";
import type { UploadedImageInput } from "../../lib/image-data";
import type { CreatableNodeKind } from "./CanvasActionsContext";
import { Button } from "../ui/Button";
import { SidePanel } from "./SidePanel";

// Non-first-screen dialogs are loaded on demand so opening a canvas does not
// download their content and helper libraries up front.
const Lightbox = lazy(() =>
  import("./modals/Lightbox").then((module) => ({ default: module.Lightbox })),
);
const HelpModal = lazy(() =>
  import("./modals/HelpModal").then((module) => ({
    default: module.HelpModal,
  })),
);
const NodeInfoModal = lazy(() =>
  import("./panels/NodeInfoModal").then((module) => ({
    default: module.NodeInfoModal,
  })),
);
const RequestPreviewModal = lazy(() =>
  import("./panels/RequestPreviewModal").then((module) => ({
    default: module.RequestPreviewModal,
  })),
);
const ConfirmDialog = lazy(() =>
  import("../ui/ConfirmDialog").then((module) => ({
    default: module.ConfirmDialog,
  })),
);

export function CanvasSidePanelOverlay({
  nodes,
  onClose,
  onAddNode,
  onAddImage,
  onFocusNode,
  onCreatePromptNode,
}: {
  nodes: CanvasNode[];
  onClose: () => void;
  onAddNode: (kind: CreatableNodeKind) => void;
  onAddImage: (upload: UploadedImageInput, name: string) => void;
  onFocusNode: (id: string) => void;
  onCreatePromptNode: (prompt: string) => void;
}) {
  return (
    <>
      <div
        className="fixed inset-0 z-[140] bg-black/55 backdrop-blur-[1px] sm:hidden"
        aria-hidden="true"
        data-testid="side-panel-backdrop"
        onClick={onClose}
      />
      <SidePanel
        nodes={nodes}
        onClose={onClose}
        onAddNode={onAddNode}
        onAddImage={onAddImage}
        onFocusNode={onFocusNode}
        onCreatePromptNode={onCreatePromptNode}
      />
    </>
  );
}

export function CanvasEmptyState({
  onAddNode,
}: {
  onAddNode: (kind: CreatableNodeKind) => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-4">
      <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-ink-700/80 bg-ink-850/90 p-6 text-center shadow-2xl backdrop-blur-xl">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-brand-300/25 bg-brand-300/10 text-brand-300">
          <Sparkles size={20} />
        </div>
        <h2 className="mt-3.5 font-display text-base font-semibold text-cream">
          画布空空如也
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-sand-400">
          从左侧工具栏添加文本、图片、视频或便签节点，双击空白也能快速创建。
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button
            size="sm"
            leftIcon={<Type size={14} />}
            onClick={() => onAddNode("text")}
          >
            添加文本节点
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CanvasModals({
  lightbox,
  onCloseLightbox,
  helpOpen,
  onCloseHelp,
  infoNode,
  onCloseInfo,
  previewNodeId,
  onClosePreview,
  confirmClearOpen,
  onConfirmClear,
  onCloseConfirmClear,
}: {
  lightbox: LightboxPayload | null;
  onCloseLightbox: () => void;
  helpOpen: boolean;
  onCloseHelp: () => void;
  infoNode: CanvasNode | null;
  onCloseInfo: () => void;
  previewNodeId: string | null;
  onClosePreview: () => void;
  confirmClearOpen: boolean;
  onConfirmClear: () => void;
  onCloseConfirmClear: () => void;
}) {
  return (
    <Suspense fallback={null}>
      {lightbox && <Lightbox payload={lightbox} onClose={onCloseLightbox} />}
      {helpOpen && <HelpModal open onClose={onCloseHelp} />}
      {infoNode && <NodeInfoModal node={infoNode} onClose={onCloseInfo} />}
      {previewNodeId && (
        <RequestPreviewModal nodeId={previewNodeId} onClose={onClosePreview} />
      )}
      {confirmClearOpen && (
        <ConfirmDialog
          open
          title="清空画布"
          description="将移除画布上的全部节点与连线，且无法通过撤销恢复。确定继续吗？"
          confirmLabel="清空画布"
          danger
          onConfirm={onConfirmClear}
          onClose={onCloseConfirmClear}
          testId="clear-canvas-confirm"
        />
      )}
    </Suspense>
  );
}
