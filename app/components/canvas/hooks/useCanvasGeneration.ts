import { useCallback } from "react";
import type { CanvasEdge, CanvasNode } from "../../../lib/types";
import type { UpdateNodeData } from "../CanvasActionsContext";
import { useNodeRunControllers } from "./useNodeRunControllers";
import { runImageNodeRequest } from "./node-runners/image";
import { runTextNodeRequest } from "./node-runners/text";
import type { ToastFn } from "./node-runners/types";
import { runVideoNodeRequest } from "./node-runners/video";

export function useCanvasGeneration({
  nodesRef,
  edgesRef,
  updateNodeData,
  apiKey,
  ensureApiKey,
  toast,
}: {
  nodesRef: { current: CanvasNode[] };
  edgesRef: { current: CanvasEdge[] };
  updateNodeData: UpdateNodeData;
  apiKey: string;
  ensureApiKey: (reason?: string) => boolean;
  toast: ToastFn;
}) {
  const { beginNodeRun, cancelNodeRun, abortNode, abortAll } =
    useNodeRunControllers();

  const runTextNode = useCallback(
    async (id: string) => {
      await runTextNodeRequest(id, {
        nodesRef,
        edgesRef,
        updateNodeData,
        apiKey,
        ensureApiKey,
        toast,
        beginNodeRun,
      });
    },
    [
      apiKey,
      beginNodeRun,
      edgesRef,
      ensureApiKey,
      nodesRef,
      toast,
      updateNodeData,
    ],
  );

  const runImageNode = useCallback(
    async (id: string) => {
      await runImageNodeRequest(id, {
        nodesRef,
        edgesRef,
        updateNodeData,
        apiKey,
        ensureApiKey,
        toast,
        beginNodeRun,
      });
    },
    [
      apiKey,
      beginNodeRun,
      edgesRef,
      ensureApiKey,
      nodesRef,
      toast,
      updateNodeData,
    ],
  );

  const runVideoNode = useCallback(
    async (id: string) => {
      await runVideoNodeRequest(id, {
        nodesRef,
        edgesRef,
        updateNodeData,
        apiKey,
        ensureApiKey,
        toast,
        beginNodeRun,
      });
    },
    [
      apiKey,
      beginNodeRun,
      edgesRef,
      ensureApiKey,
      nodesRef,
      toast,
      updateNodeData,
    ],
  );

  const retryNode = useCallback(
    async (id: string) => {
      const node = nodesRef.current.find((item) => item.id === id);
      if (!node) return;
      if (node.type === "text") return runTextNode(id);
      if (node.type === "image") return runImageNode(id);
      if (node.type === "video") {
        const data = node.data as import("../../../lib/types").VideoNodeData;
        if (data.submissionUncertain) {
          updateNodeData(id, {
            submissionUncertain: undefined,
            error:
              "已解除重复提交保护。若确认此前没有创建任务，请再次点击重试。",
          });
          toast(
            "请先确认此前没有创建视频任务；再次点击重试才会重新提交。",
            "info",
          );
          return;
        }
        return runVideoNode(id);
      }
    },
    [nodesRef, runImageNode, runTextNode, runVideoNode],
  );

  return {
    runTextNode,
    runImageNode,
    runVideoNode,
    cancelNodeRun,
    retryNode,
    abortAll,
    abortNode,
  };
}
