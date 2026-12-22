import type {
  CanvasEdge,
  CanvasNode,
  ImageNodeData,
  Project,
  ProjectMeta,
  ProjectTemplate,
} from "./types";
import { uid } from "./utils";
import { cloneNodeData } from "./node-data-clone";
import { getImageThumbnailUrl } from "./image-data";
import { PROJECT_SCHEMA_VERSION } from "./projects-schema";
import { createNoteNode } from "./node-factories";
import { createSampleProjectRecord } from "./sample-project";
import {
  disableInitialAutoLayout,
  initialAutoLayoutForNewProject,
} from "./project-initial-layout";

export { normalizeProject } from "./projects-schema";
export {
  NODE_DEFAULT_WIDTH,
  NODE_ESTIMATES,
  createNoteNode,
  createTextNode,
  createImageNode,
  createVideoNode,
  createGroupNode,
  defaultTextData,
  defaultImageData,
  defaultVideoData,
  makeEdge,
} from "./node-factories";
export { createSampleProjectRecord } from "./sample-project";

export const DEFAULT_SETTINGS: Required<import("./types").ProjectSettings> = {
  backgroundMode: "dots",
  showImageInfo: false,
  theme: "dark",
};
export const WELCOME_NOTE_TEXT =
  "从左侧工具栏或侧边栏添加节点，拖拽节点右侧圆点连到下一个节点。\n\n双击空白处可快速创建节点；右键节点、连线或空白处打开菜单；选中多个节点后按 Ctrl+G 打组。\n\n点击连线中点的小按钮，或选中连线后按 Delete，即可断开连线。\n\n所有作品只保存在当前浏览器，API Key 也只保存在本机。";

export function createProjectRecord(
  options: {
    id?: string;
    name?: string;
    template?: ProjectTemplate;
    now?: number;
  } = {},
): Project {
  const now = options.now ?? Date.now();
  const template = options.template ?? "blank";
  const id = options.id ?? uid("canvas");

  if (template === "sample") {
    return createSampleProjectRecord({ id, now, name: options.name });
  }

  const welcome = createNoteNode(
    { x: 140, y: 150 },
    { title: "欢迎来到小殷AI画布", content: WELCOME_NOTE_TEXT },
    "note-welcome",
  );

  return {
    id,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: options.name ?? "未命名画布",
    createdAt: now,
    updatedAt: now,
    revision: 0,
    nodes: [welcome],
    edges: [],
    template: "blank",
    initialAutoLayoutPending: initialAutoLayoutForNewProject(),
  };
}

export function duplicateProjectRecord(
  project: Project,
  now = Date.now(),
): Project {
  const copy: Project = {
    ...project,
    nodes: project.nodes.map((node) => ({
      ...node,
      position: { ...node.position },
      data: cloneNodeData(node.data),
      style: node.style ? { ...node.style } : undefined,
    })),
    edges: project.edges.map((edge) => ({
      ...edge,
      data: edge.data ? { ...edge.data } : undefined,
    })),
    settings: project.settings ? { ...project.settings } : undefined,
  };
  return disableInitialAutoLayout({
    ...copy,
    id: uid("canvas"),
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: `${project.name.replace(/ 副本( \d+)?$/, "")} 副本`,
    createdAt: now,
    updatedAt: now,
    revision: 0,
    forkedFrom: project.id,
  });
}

export function compactNode(node: CanvasNode): CanvasNode {
  const compact: CanvasNode = {
    id: node.id,
    type: node.type,
    position: { x: node.position.x, y: node.position.y },
    data: node.data,
  };
  if (node.style) compact.style = node.style;
  if (typeof node.width === "number") compact.width = node.width;
  if (typeof node.height === "number") compact.height = node.height;
  if (node.hidden !== undefined) compact.hidden = node.hidden;
  if (node.dragHandle !== undefined) compact.dragHandle = node.dragHandle;
  if (node.zIndex !== undefined) compact.zIndex = node.zIndex;
  return compact;
}

export function compactEdges(edges: CanvasEdge[]): CanvasEdge[] {
  return edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? undefined,
    targetHandle: edge.targetHandle ?? undefined,
    type: edge.type ?? "disconnectable",
    data: edge.data,
  }));
}

export function projectToMeta(project: Project): ProjectMeta {
  const counts: Record<string, number> = {
    note: 0,
    text: 0,
    image: 0,
    video: 0,
    group: 0,
  };
  let thumbnail: string | undefined;
  for (const node of project.nodes) {
    if (node.type && node.type in counts) counts[node.type] += 1;
    if (!thumbnail && node.type === "image") {
      const imageUrl = getImageThumbnailUrl(node.data as ImageNodeData);
      if (imageUrl) thumbnail = imageUrl;
    }
  }
  const parts: string[] = [];
  if (counts.note) parts.push(`${counts.note} 便签`);
  if (counts.text) parts.push(`${counts.text} 文本`);
  if (counts.image) parts.push(`${counts.image} 图片`);
  if (counts.video) parts.push(`${counts.video} 视频`);
  if (counts.group) parts.push(`${counts.group} 分组`);
  return {
    id: project.id,
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    revision: project.revision,
    nodeCount: project.nodes.length,
    edgeCount: project.edges.length,
    thumbnail,
    template: project.template,
    summary: parts.length ? parts.join(" · ") : "空白画布",
  };
}

/**
 * Clears in-flight generation state after a reload: text/image requests cannot
 * be resumed, while video tasks with a stored videoId keep polling in the node.
 */
export function resetInterruptedTasks(nodes: CanvasNode[]): CanvasNode[] {
  let changed = false;
  const next = nodes.map((node) => {
    const data = node.data as Record<string, unknown>;
    if (node.type === "text" || node.type === "image") {
      if (data.status === "running") {
        changed = true;
        return {
          ...node,
          data: {
            ...data,
            status: "idle",
            error: "上次生成在页面刷新时中断，请重新生成。",
          } as CanvasNode["data"],
        };
      }
      return node;
    }
    if (node.type === "video") {
      const status = data.status;
      const videoId = typeof data.videoId === "string" ? data.videoId : "";
      if (status === "running") {
        changed = true;
        return {
          ...node,
          data: {
            ...data,
            status: "idle",
            error: "上次提交在页面刷新时中断，请重新生成。",
          } as CanvasNode["data"],
        };
      }
      if ((status === "queued" || status === "in_progress") && !videoId) {
        changed = true;
        return {
          ...node,
          data: {
            ...data,
            status: "idle",
            progress: 0,
            error: "视频任务缺少任务编号，请重新生成。",
          } as CanvasNode["data"],
        };
      }
    }
    return node;
  });
  return changed ? next : nodes;
}

export function describeProjectTemplate(template?: ProjectTemplate): string {
  if (template === "sample") return "示例工作流";
  if (template === "upload") return "上传素材";
  return "自由画布";
}
