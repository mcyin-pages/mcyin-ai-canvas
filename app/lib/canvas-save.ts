import type { CanvasEdge, CanvasNode, Project, ProjectSettings } from "./types";
import type { Viewport } from "@xyflow/react";
import { compactEdges, compactNode } from "./projects";
import { PROJECT_SCHEMA_VERSION } from "./projects-schema";

const nodeDataObjectIds = new WeakMap<object, number>();
let nextNodeDataObjectId = 1;
const nodeChunkCache = new WeakMap<CanvasNode, string>();
const edgeChunkCache = new WeakMap<CanvasEdge, string>();

function objectIdentity(value: unknown): number {
  if (!value || typeof value !== "object") return 0;
  const key = value as object;
  let id = nodeDataObjectIds.get(key);
  if (!id) {
    id = nextNodeDataObjectId;
    nextNodeDataObjectId += 1;
    nodeDataObjectIds.set(key, id);
  }
  return id;
}

/**
 * Cheap change detector for auto-save: ignores selection/measurement-only
 * updates and uses data object identity instead of re-serializing embedded images.
 */
function autoSaveNodeChunk(node: CanvasNode): string {
  const cached = nodeChunkCache.get(node);
  if (cached !== undefined) return cached;
  const chunk = `n:${node.id}:${node.type}:${node.position.x},${node.position.y}:${
    node.width ?? ""
  }:${node.height ?? ""}:${node.hidden ? 1 : 0}:${node.zIndex ?? ""}:${
    node.style ? JSON.stringify(node.style) : ""
  }:${objectIdentity(node.data)}`;
  nodeChunkCache.set(node, chunk);
  return chunk;
}

function autoSaveEdgeChunk(edge: CanvasEdge): string {
  const cached = edgeChunkCache.get(edge);
  if (cached !== undefined) return cached;
  const chunk = `e:${edge.id}:${edge.source}:${edge.target}:${edge.sourceHandle ?? ""}:${
    edge.targetHandle ?? ""
  }:${edge.type ?? ""}:${objectIdentity(edge.data)}`;
  edgeChunkCache.set(edge, chunk);
  return chunk;
}

export function autoSaveSignature(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  name: string,
  viewport: Viewport | undefined,
  settings: ProjectSettings,
): string {
  const chunks: string[] = [
    name.trim(),
    `${viewport?.x ?? ""},${viewport?.y ?? ""},${viewport?.zoom ?? ""}`,
    `${settings.backgroundMode ?? ""},${settings.showImageInfo ? 1 : 0},${settings.theme ?? ""}`,
  ];
  for (const node of nodes) chunks.push(autoSaveNodeChunk(node));
  for (const edge of edges) chunks.push(autoSaveEdgeChunk(edge));
  return chunks.join("|");
}

export type ProjectBaseFields = Pick<
  Project,
  | "createdAt"
  | "template"
  | "initialAutoLayoutPending"
  | "forkedFrom"
  | "revision"
  | "recoveryWarnings"
>;

export function createProjectSnapshot(input: {
  projectId: string;
  name: string;
  base: ProjectBaseFields;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport: Viewport | undefined;
  settings: ProjectSettings;
}): Project {
  return {
    id: input.projectId,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: input.name.trim() || "未命名画布",
    createdAt: input.base.createdAt,
    updatedAt: Date.now(),
    revision: input.base.revision,
    nodes: input.nodes.map(compactNode),
    edges: compactEdges(input.edges),
    viewport: input.viewport,
    template: input.base.template,
    initialAutoLayoutPending: input.base.initialAutoLayoutPending,
    forkedFrom: input.base.forkedFrom,
    recoveryWarnings: input.base.recoveryWarnings,
    settings: input.settings,
  };
}
