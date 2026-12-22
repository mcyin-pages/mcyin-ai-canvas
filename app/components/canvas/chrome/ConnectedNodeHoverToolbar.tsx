import { useSyncExternalStore } from "react";
import { useViewportStore } from "@xyflow/react";
import type {
  CanvasNode,
  ImageNodeData,
  VideoNodeData,
} from "../../../lib/types";
import { getPrimaryImageUrl } from "../../../lib/image-data";
import { getGroupId, nodeWidth } from "../../../lib/groups";
import { useCanvasHover } from "../CanvasHoverContext";
import {
  NodeHoverToolbar,
  type HoverToolbarActions,
} from "../NodeHoverToolbar";
import type {
  CanvasToolbarActions,
  CanvasToolbarAnchor,
  CanvasToolbarLayersProps,
  CanvasToolbarMedia,
} from "../CanvasToolbarTypes";

function getToolbarAnchor(node: CanvasNode): NonNullable<CanvasToolbarAnchor> {
  return {
    x: node.position.x + nodeWidth(node) / 2,
    y: node.position.y,
  };
}

function getToolbarMedia(node: CanvasNode): CanvasToolbarMedia {
  if (node.type === "image") {
    const data = node.data as ImageNodeData;
    const imageUrl = getPrimaryImageUrl(data);
    return imageUrl
      ? {
          type: "image",
          url: imageUrl,
          title: data.prompt || "图片预览",
          filename: `mcyin-image-${node.id}.png`,
        }
      : null;
  }
  if (node.type === "video") {
    const data = node.data as VideoNodeData;
    return data.videoUrl
      ? {
          type: "video",
          url: data.videoUrl,
          title: data.prompt || "视频预览",
          filename: `mcyin-video-${node.id}.mp4`,
        }
      : null;
  }
  return null;
}

function HoverToolbarPositioned({
  node,
  actions,
}: {
  node: CanvasNode;
  actions: CanvasToolbarActions;
}) {
  const [x, y, zoom] = useViewportStore((state) => state.transform);
  const anchor = getToolbarAnchor(node);
  const toolbarMedia = getToolbarMedia(node);
  const left = x + anchor.x * zoom;
  const top = y + anchor.y * zoom - 12;
  const hoverActions: HoverToolbarActions = {
    onInfo: () => actions.onOpenInfo(node.id),
    onDownload: toolbarMedia
      ? () => actions.onDownloadMedia(toolbarMedia)
      : undefined,
    onView: toolbarMedia ? () => actions.onViewMedia(toolbarMedia) : undefined,
    onRetry:
      (node.data as { status?: string }).status === "error"
        ? () => actions.onRetryNode(node.id)
        : undefined,
    onDuplicate: () => actions.onDuplicateNode(node.id),
    onDelete: () => actions.onDeleteNode(node.id),
    onFocus: () => actions.onFocusNode(node.id),
    onUngroup:
      node.type === "group" || getGroupId(node)
        ? () => actions.onUngroupNodes([node.id])
        : undefined,
  };

  return (
    <NodeHoverToolbar
      node={node}
      left={left}
      top={top}
      onMouseEnter={() => actions.onToolbarEnter(node.id)}
      onMouseLeave={() => actions.onToolbarLeave(node.id)}
      actions={hoverActions}
    />
  );
}

/**
 * Subscribes to the hover store and derives the hovered/selected toolbar node.
 * Only this leaf re-renders when the pointer moves between nodes.
 */
export function ConnectedNodeHoverToolbar({
  isNarrowScreen,
  isDragging,
  multiSelectMode,
  selectedNodeId,
  actions,
}: Pick<
  CanvasToolbarLayersProps,
  "isNarrowScreen" | "isDragging" | "multiSelectMode" | "actions"
> & { selectedNodeId: string | null }) {
  const { store, getNodes } = useCanvasHover();
  const hoveredNodeId = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  if (isDragging || multiSelectMode) return null;

  // Touch screens have no real hover: a tap can leave `hoveredNodeId` stuck, which
  // would pin the hover toolbar on screen after the node is dismissed. On narrow
  // screens only show the toolbar for the single selected node.
  const nodes = getNodes();
  const singleSelected = selectedNodeId
    ? (nodes.find((node) => node.id === selectedNodeId) ?? null)
    : null;
  const hoveredNode = hoveredNodeId
    ? (nodes.find((node) => node.id === hoveredNodeId) ?? null)
    : null;
  const toolbarNode = isNarrowScreen
    ? singleSelected
    : (hoveredNode ?? singleSelected);
  if (!toolbarNode) return null;

  return <HoverToolbarPositioned node={toolbarNode} actions={actions} />;
}
