import type { XYPosition } from "@xyflow/react";
import {
  Image as ImageIcon,
  StickyNote,
  Type,
  Upload,
  Video,
} from "lucide-react";
import type { CreatableNodeKind } from "../CanvasActionsContext";
import { CanvasMenu } from "./CanvasMenu";
import type { CreateMenuState } from "./context-menu-state";

export function CreateMenu({
  createMenu,
  onClose,
  onAddNode,
  onTriggerUploadNew,
  onCreateFromConnection,
}: {
  createMenu: CreateMenuState;
  onClose: () => void;
  onAddNode: (kind: CreatableNodeKind, position?: XYPosition) => void;
  onTriggerUploadNew: (position?: XYPosition) => void;
  onCreateFromConnection: (kind: CreatableNodeKind) => void;
}) {
  return (
    <CanvasMenu
      x={createMenu.x}
      y={createMenu.y}
      title={
        createMenu.sourceNodeId
          ? "引用该节点生成"
          : createMenu.targetNodeId
            ? "添加上游节点"
            : "添加节点"
      }
      testId="node-create-menu"
      onClose={onClose}
      items={
        createMenu.sourceNodeId
          ? [
              {
                type: "item",
                id: "create-text",
                label: "文本生成",
                icon: <Type size={13} />,
                onSelect: () => onCreateFromConnection("text"),
              },
              {
                type: "item",
                id: "create-image",
                label: "图片生成",
                icon: <ImageIcon size={13} />,
                onSelect: () => onCreateFromConnection("image"),
              },
              {
                type: "item",
                id: "create-video",
                label: "视频生成",
                icon: <Video size={13} />,
                onSelect: () => onCreateFromConnection("video"),
              },
            ]
          : createMenu.targetNodeId
            ? [
                {
                  type: "item",
                  id: "create-note",
                  label: "灵感便签",
                  icon: <StickyNote size={13} />,
                  onSelect: () => onCreateFromConnection("note"),
                },
                {
                  type: "item",
                  id: "create-text",
                  label: "文本生成",
                  icon: <Type size={13} />,
                  onSelect: () => onCreateFromConnection("text"),
                },
                {
                  type: "item",
                  id: "create-image",
                  label: "图片生成",
                  icon: <ImageIcon size={13} />,
                  onSelect: () => onCreateFromConnection("image"),
                },
              ]
            : [
                {
                  type: "item",
                  id: "create-text",
                  label: "文本生成",
                  icon: <Type size={13} />,
                  onSelect: () => onAddNode("text", createMenu.flow),
                },
                {
                  type: "item",
                  id: "create-image",
                  label: "图片生成",
                  icon: <ImageIcon size={13} />,
                  onSelect: () => onAddNode("image", createMenu.flow),
                },
                {
                  type: "item",
                  id: "create-video",
                  label: "视频生成",
                  icon: <Video size={13} />,
                  onSelect: () => onAddNode("video", createMenu.flow),
                },
                {
                  type: "item",
                  id: "create-note",
                  label: "灵感便签",
                  icon: <StickyNote size={13} />,
                  onSelect: () => onAddNode("note", createMenu.flow),
                },
                { type: "separator", id: "create-sep" },
                {
                  type: "item",
                  id: "create-upload",
                  label: "上传图片",
                  icon: <Upload size={13} />,
                  onSelect: () => onTriggerUploadNew(createMenu.flow),
                },
              ]
      }
    />
  );
}
