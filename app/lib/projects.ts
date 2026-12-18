import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeKind,
  GroupNodeData,
  ImageNodeData,
  NoteNodeData,
  Project,
  ProjectMeta,
  ProjectSettings,
  ProjectTemplate,
  TextNodeData,
  VideoNodeData,
} from "./types";
import { uid } from "./utils";

export const NODE_DEFAULT_WIDTH = {
  note: 320,
  text: 360,
  image: 360,
  video: 380,
  group: 560,
} as const;

export const NODE_ESTIMATES: Record<CanvasNodeKind, { w: number; h: number }> = {
  note: { w: 320, h: 260 },
  text: { w: 360, h: 280 },
  image: { w: 360, h: 360 },
  video: { w: 380, h: 320 },
  group: { w: 560, h: 360 },
};

export const DEFAULT_SETTINGS: Required<ProjectSettings> = {
  backgroundMode: "dots",
  showImageInfo: false,
  theme: "dark",
};

export function createNoteNode(
  position: { x: number; y: number },
  data: NoteNodeData,
  id = uid("note"),
): CanvasNode {
  return {
    id,
    type: "note",
    position,
    data,
    style: { width: NODE_DEFAULT_WIDTH.note },
  };
}

export function createTextNode(
  position: { x: number; y: number },
  data: TextNodeData,
  id = uid("text"),
): CanvasNode {
  return {
    id,
    type: "text",
    position,
    data,
    style: { width: NODE_DEFAULT_WIDTH.text },
  };
}

export function createImageNode(
  position: { x: number; y: number },
  data: ImageNodeData,
  id = uid("image"),
): CanvasNode {
  return {
    id,
    type: "image",
    position,
    data,
    style: { width: NODE_DEFAULT_WIDTH.image },
  };
}

export function createVideoNode(
  position: { x: number; y: number },
  data: VideoNodeData,
  id = uid("video"),
): CanvasNode {
  return {
    id,
    type: "video",
    position,
    data,
    style: { width: NODE_DEFAULT_WIDTH.video },
  };
}

export function createGroupNode(
  position: { x: number; y: number },
  data: GroupNodeData,
  id = uid("group"),
): CanvasNode {
  return {
    id,
    type: "group",
    position,
    data,
    style: { width: NODE_ESTIMATES.group.w, height: NODE_ESTIMATES.group.h },
    width: NODE_ESTIMATES.group.w,
    height: NODE_ESTIMATES.group.h,
  };
}

export function defaultTextData(prompt = ""): TextNodeData {
  return { prompt, result: "", status: "idle", thinking: false };
}

export function defaultImageData(prompt = "", overrides: Partial<ImageNodeData> = {}): ImageNodeData {
  return {
    prompt,
    size: "1K",
    ratio: "16:9",
    status: "idle",
    ...overrides,
  };
}

export function defaultVideoData(overrides: Partial<VideoNodeData> = {}): VideoNodeData {
  return {
    prompt: "",
    mode: "text",
    seconds: "5",
    aspectRatio: "16:9",
    firstFrame: "",
    lastFrame: "",
    refImageUrlInput: "",
    refAudioUrlsInput: "",
    status: "idle",
    progress: 0,
    ...overrides,
  };
}

export function makeEdge(source: string, target: string, id?: string, createdAt?: number): CanvasEdge {
  return {
    id: id ?? uid("edge"),
    source,
    target,
    sourceHandle: "out",
    targetHandle: "in",
    type: "disconnectable",
    data: { createdAt: createdAt ?? Date.now() },
  };
}

export const WELCOME_NOTE_TEXT =
  "从左侧工具栏或侧边栏添加节点，拖拽节点右侧圆点连到下一个节点。\n\n双击空白处可快速创建节点；右键节点、连线或空白处打开菜单；选中多个节点后按 Ctrl+G 打组。\n\n点击连线中点的小按钮，或选中连线后按 Delete，即可断开连线。\n\n想快速体验？点击右上角「示例流程」，会打开一条便签 → 文本 → 图片 → 首尾帧视频的完整工作流。\n\n所有作品只保存在当前浏览器，API Key 也只保存在本机。";

export function createProjectRecord(options: {
  id?: string;
  name?: string;
  template?: ProjectTemplate;
  now?: number;
} = {}): Project {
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
    name: options.name ?? "未命名画布",
    createdAt: now,
    updatedAt: now,
    nodes: [welcome],
    edges: [],
    template: "blank",
  };
}

export function createSampleProjectRecord(options: {
  id?: string;
  name?: string;
  now?: number;
} = {}): Project {
  const now = options.now ?? Date.now();
  const id = options.id ?? uid("canvas");
  // Phones are portrait and narrow, so a horizontal 4-column flow would either be
  // clipped or shrunk to an unreadable zoom. Stack it vertically instead and let
  // the canvas auto-fit the whole flow on first open (no hard-coded viewport).
  const compactLayout =
    typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches;
  const note = createNoteNode(
    compactLayout ? { x: 20, y: 20 } : { x: 40, y: 150 },
    {
      title: "灵感脚本 · 琥珀雨夜",
      content:
        "雨后初晴的未来城市，暖金色霓虹倒映在湿润的石板路上。一位穿琥珀色风衣的旅人停在街角，抬头望向缓缓亮起的巨幅光影。",
    },
    "sample-note",
  );
  const sampleTextContent =
    "**镜头一 · 低角度，贴地缓推**\n\n黑场。先听见一滴水从檐角坠入水洼，\"嗒\"，涟漪荡开，把一整条街倒扣在碎裂的暖光里。镜头贴地四指宽，沿湿石板向前滑——每一块砖都亮着，像一池熔化的琥珀。远处，未来城市的轮廓在雨雾中浮起：悬浮的磁轨弧、半透明幕墙的塔楼群，尚未完全褪去的云层从缝隙间漏下一线夕光，把整条街染成蜂蜜色。\n\n**镜头二 · 中景，缓慢上摇**\n\n街角。镜头从水洼反射中升起，越过一只沾了雨珠的皮靴，沿琥珀色风衣的下摆向上滑——面料被水汽洇深，扣子间还凝着细密的水珠。旅人没有伞，肩线微微前倾，像是被什么拽住了脚步。他停在两家店铺之间的窄缝里，身后是蒸腾的白雾，身前是整条被霓虹浸透的长街。\n\n**镜头三 · 跟随仰角，一镜到底**\n\n他的下颌抬起。镜头跟着他视线上摇——先掠过头顶交错的光缆和悬停的清洁无人机，再越过三层楼的暖金色招牌，最后落在那面横跨天际的巨幅光影上。它正在亮：从底部一条细线开始，像日食的金环逐帧展开，将整片夜幕撕开一道发光的裂口。光倾泻下来，先打湿了他风衣的领口，再漫过鼻梁、眉骨，把半张脸泡进蜜色的光里，另一半沉在对面暗紫的楼影中。\n\n他呼吸轻了一下。风把一缕湿发吹到颊边，他没有去拨。\n\n**镜头四 · 拉远，高角度俯拍，长定**\n\n画面缓缓抬升。旅人在街角缩成一个琥珀色的小剪影，被巨幅光映成一条亮边。脚下的水洼把天光、霓虹、他本人的倒影揉成一团，雨停了，但城市还在滴。远处又一声\"嗒\"。\n\n切黑。";
  const sampleTextUsage = { promptTokens: 148, completionTokens: 746, totalTokens: 894 };
  const text = createTextNode(
    compactLayout ? { x: 20, y: 340 } : { x: 470, y: 136 },
    {
      ...defaultTextData(
        "把便签里的灵感扩写成一段的电影感画面描述，突出主体、环境、光影和镜头运动，语言凝练有画面感",
      ),
      result: sampleTextContent,
      texts: [
        {
          id: "sample-text-1",
          content: sampleTextContent,
          createdAt: now,
          usage: sampleTextUsage,
          elapsedMs: 6147,
        },
      ],
      primaryTextId: "sample-text-1",
      status: "success",
      thinking: true,
      usage: sampleTextUsage,
      elapsedMs: 6147,
    },
    "sample-text",
  );
  const sampleImageUrl = "https://ai-canvas.mcyin.com/samples/sample.png";
  const image = createImageNode(
    compactLayout ? { x: 20, y: 790 } : { x: 940, y: 118 },
    defaultImageData("", {
      size: "4K",
      ratio: "16:9",
      status: "success",
      imageUrl: sampleImageUrl,
      images: [{ id: "sample-image-1", url: sampleImageUrl, createdAt: now }],
      primaryImageId: "sample-image-1",
      source: "generated",
      usedRefs: 0,
      elapsedMs: 20497,
    }),
    "sample-image",
  );
  const video = createVideoNode(
    compactLayout ? { x: 20, y: 1100 } : { x: 1410, y: 118 },
    defaultVideoData({
      prompt: "",
      mode: "keyframe",
      seconds: "12",
      aspectRatio: "16:9",
      status: "success",
      progress: 100,
      videoUrl: "https://ai-canvas.mcyin.com/samples/sample.mp4",
      taskId: "task_9W3O4cLUePP7iNHQriO4pcnxlZPugE8n",
      videoId: "task_9W3O4cLUePP7iNHQriO4pcnxlZPugE8n",
      startedAt: 1797557505940,
      submittedMode: "keyframe",
      submittedSeconds: "12",
      elapsedMs: 484461,
    }),
    "sample-video",
  );

  return {
    id,
    name: options.name ?? "示例流程 · 琥珀雨夜",
    createdAt: now,
    updatedAt: now,
    nodes: [note, text, image, video],
    edges: [
      makeEdge("sample-note", "sample-text", "sample-edge-1", 1797557185063),
      makeEdge("sample-image", "sample-video", "sample-edge-3", 1797557185063),
      makeEdge("sample-text", "sample-image", "edge_b42b8f8d", 1797557228073),
      makeEdge("sample-text", "sample-video", "edge_d3ca745b", 1797557451704),
    ],
    // The desktop sample opens with a hand-tuned framing; on narrow screens leave
    // the viewport empty so React Flow fits the vertical flow to the screen.
    viewport: compactLayout ? undefined : { x: 612, y: 131, zoom: 1 },
    template: "sample",
  };
}

export function duplicateProjectRecord(project: Project, now = Date.now()): Project {
  const copy: Project = JSON.parse(JSON.stringify(project));
  return {
    ...copy,
    id: uid("canvas"),
    name: `${project.name.replace(/ 副本( \d+)?$/, "")} 副本`,
    createdAt: now,
    updatedAt: now,
    forkedFrom: project.id,
  };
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
  const counts: Record<string, number> = { note: 0, text: 0, image: 0, video: 0, group: 0 };
  let thumbnail: string | undefined;
  for (const node of project.nodes) {
    if (node.type && node.type in counts) counts[node.type] += 1;
    if (!thumbnail && node.type === "image") {
      const imageUrl = (node.data as ImageNodeData).imageUrl;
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
    nodeCount: project.nodes.length,
    edgeCount: project.edges.length,
    thumbnail,
    template: project.template,
    summary: parts.length ? parts.join(" · ") : "空白画布",
  };
}

function normalizeSettings(raw: unknown): ProjectSettings | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const record = raw as Partial<ProjectSettings>;
  const settings: ProjectSettings = {};
  if (record.backgroundMode === "dots" || record.backgroundMode === "lines" || record.backgroundMode === "blank") {
    settings.backgroundMode = record.backgroundMode;
  }
  if (typeof record.showImageInfo === "boolean") settings.showImageInfo = record.showImageInfo;
  if (record.theme === "dark" || record.theme === "light") settings.theme = record.theme;
  return Object.keys(settings).length ? settings : undefined;
}

/** Legacy "reference" video mode is merged into the automatic "text" mode. */
function normalizeNodeRecord(node: CanvasNode): CanvasNode {
  if (node.type !== "video") return node;
  const data = node.data as Record<string, unknown>;
  if (data.mode === "text" || data.mode === "keyframe") return node;
  return { ...node, data: { ...data, mode: "text" } as CanvasNode["data"] };
}

/** Defensive normalization for records loaded from browser storage. */
export function normalizeProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Partial<Project>;
  if (typeof record.id !== "string" || !record.id) return null;
  const nodes = Array.isArray(record.nodes)
    ? record.nodes
        .filter((node): node is CanvasNode => Boolean(node && typeof node.id === "string" && node.position))
        .map(normalizeNodeRecord)
    : [];
  const edges = Array.isArray(record.edges)
    ? record.edges.filter(
        (edge): edge is CanvasEdge =>
          Boolean(edge && typeof edge.id === "string" && typeof edge.source === "string" && typeof edge.target === "string"),
      )
    : [];
  const now = Date.now();
  return {
    id: record.id,
    name: typeof record.name === "string" && record.name.trim() ? record.name : "未命名画布",
    createdAt: typeof record.createdAt === "number" ? record.createdAt : now,
    updatedAt: typeof record.updatedAt === "number" ? record.updatedAt : now,
    nodes,
    edges,
    viewport: record.viewport,
    template: record.template,
    forkedFrom: record.forkedFrom,
    settings: normalizeSettings(record.settings),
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
          data: { ...data, status: "idle", error: "上次提交在页面刷新时中断，请重新生成。" } as CanvasNode["data"],
        };
      }
      if ((status === "queued" || status === "in_progress") && !videoId) {
        changed = true;
        return {
          ...node,
          data: { ...data, status: "idle", progress: 0, error: "视频任务缺少任务编号，请重新生成。" } as CanvasNode["data"],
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
