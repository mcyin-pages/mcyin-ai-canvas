import { AGNES_BASE_URL } from "./constants";
import {
  buildImagePayload,
  buildTextPayload,
  buildVideoRequest,
  getErrorMessage,
} from "./agnes";
import {
  buildImageGenerationInput,
  buildTextGenerationInput,
  buildVideoGenerationInput,
} from "./request-inputs";
import type {
  CanvasEdge,
  CanvasNode,
  ImageNodeData,
  TextNodeData,
  VideoNodeData,
} from "./types";

export type RequestPreview = {
  endpoint: string;
  method: "POST";
  payload?: unknown;
  error?: string;
};

function safeBuild(endpoint: string, build: () => unknown): RequestPreview {
  try {
    return { endpoint, method: "POST", payload: build() };
  } catch (error) {
    return { endpoint, method: "POST", error: getErrorMessage(error) };
  }
}

/** Builds the exact JSON body that would be POSTed for the given node. */
export function buildRequestPreview(
  node: CanvasNode,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): RequestPreview | null {
  if (node.type === "text") {
    return safeBuild(`${AGNES_BASE_URL}/chat/completions`, () =>
      buildTextPayload(
        buildTextGenerationInput(node.id, nodes, edges, node.data as TextNodeData),
      ),
    );
  }
  if (node.type === "image") {
    return safeBuild(`${AGNES_BASE_URL}/images/generations`, () =>
      buildImagePayload(
        buildImageGenerationInput(node.id, nodes, edges, node.data as ImageNodeData),
      ),
    );
  }
  if (node.type === "video") {
    return safeBuild(`${AGNES_BASE_URL}/videos`, () =>
      buildVideoRequest(
        buildVideoGenerationInput(node.id, nodes, edges, node.data as VideoNodeData),
      ).payload,
    );
  }
  return null;
}
