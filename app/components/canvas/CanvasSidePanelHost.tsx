import type { Dispatch, SetStateAction } from "react";
import type { XYPosition } from "@xyflow/react";
import { CanvasSidePanelOverlay } from "./CanvasOverlays";
import { createTextNode, defaultTextData } from "../../lib/projects";
import type { CanvasNode } from "../../lib/types";
import type { UploadedImageInput } from "../../lib/image-data";
import type { CreatableNodeKind } from "./CanvasActionsContext";

type ToastFn = (message: string, kind?: "success" | "error" | "info") => void;

/**
 * Mounts the workspace side panel when open and adapts its callbacks to the
 * editor's canvas commands (mobile drawer dismiss + prompt-node creation).
 */
export function CanvasSidePanelHost({
  open,
  nodes,
  isNarrowScreen,
  onClose,
  addNode,
  addUploadedImage,
  focusNode,
  setNodes,
  toast,
  findPositionForNewNode,
}: {
  open: boolean;
  nodes: CanvasNode[];
  isNarrowScreen: boolean;
  onClose: () => void;
  addNode: (kind: CreatableNodeKind) => void;
  addUploadedImage: (
    upload: UploadedImageInput,
    position?: XYPosition,
  ) => string;
  focusNode: (id: string) => void;
  setNodes: Dispatch<SetStateAction<CanvasNode[]>>;
  toast: ToastFn;
  findPositionForNewNode: (kind: CreatableNodeKind) => XYPosition;
}) {
  if (!open) return null;

  return (
    <CanvasSidePanelOverlay
      nodes={nodes}
      onClose={onClose}
      onAddNode={(kind) => {
        addNode(kind);
        // On mobile the side panel is a full-height drawer that covers
        // the canvas, so dismiss it after creating a node.
        if (isNarrowScreen) onClose();
      }}
      onAddImage={(upload) => {
        addUploadedImage(upload);
        toast("图片素材已添加到画布。", "success");
        if (isNarrowScreen) onClose();
      }}
      onFocusNode={(id) => {
        focusNode(id);
        if (isNarrowScreen) onClose();
      }}
      onCreatePromptNode={(prompt) => {
        const node = createTextNode(
          findPositionForNewNode("text"),
          defaultTextData(prompt),
        );
        setNodes((current) => [
          ...current.map((item) => ({ ...item, selected: false })),
          { ...node, selected: true },
        ]);
        toast("已创建带提示词的文本节点。", "success");
        if (isNarrowScreen) onClose();
      }}
    />
  );
}
