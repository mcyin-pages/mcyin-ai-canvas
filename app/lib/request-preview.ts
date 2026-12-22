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
import { resolveMediaSubmissionUrls } from "./utils";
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

async function safeBuild(
  endpoint: string,
  build: () => unknown | Promise<unknown>,
): Promise<RequestPreview> {
  try {
    return { endpoint, method: "POST", payload: await build() };
  } catch (error) {
    return { endpoint, method: "POST", error: getErrorMessage(error) };
  }
}

/** Builds the exact JSON body that would be POSTed for the given node. */
export async function buildRequestPreview(
  node: CanvasNode,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): Promise<RequestPreview | null> {
  if (node.type === "text") {
    return safeBuild(`${AGNES_BASE_URL}/chat/completions`, async () => {
      const input = buildTextGenerationInput(
        node.id,
        nodes,
        edges,
        node.data as TextNodeData,
      );
      const imageUrls = await resolveMediaSubmissionUrls(input.imageUrls);
      const payload = buildTextPayload({ ...input, imageUrls }, true);
      return { ...payload, stream_options: { include_usage: true } };
    });
  }
  if (node.type === "image") {
    return safeBuild(`${AGNES_BASE_URL}/images/generations`, async () => {
      const input = buildImageGenerationInput(
        node.id,
        nodes,
        edges,
        node.data as ImageNodeData,
      );
      const refImages = await resolveMediaSubmissionUrls(input.refImages);
      return buildImagePayload({ ...input, refImages });
    });
  }
  if (node.type === "video") {
    return safeBuild(
      `${AGNES_BASE_URL}/videos`,
      () =>
        buildVideoRequest(
          buildVideoGenerationInput(
            node.id,
            nodes,
            edges,
            node.data as VideoNodeData,
          ),
        ).payload,
    );
  }
  return null;
}
