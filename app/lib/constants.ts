export const APP_NAME = "小殷AI画布";
export const APP_SLUG = "mcyin-ai-canvas";
export const APP_TAGLINE = "把灵感，连成作品。";
export const GITHUB_REPO_URL = "https://github.com/mcyin-pages/mcyin-ai-canvas";

export const AGNES_ORIGIN = "https://api.agnes-ai.cn";
export const AGNES_BASE_URL = `${AGNES_ORIGIN}/v1`;
export const AGNES_POLL_URL = `${AGNES_ORIGIN}/agnesapi`;

export const AGNES_DOCS = {
  quickstart: "https://www.agnes-ai.cn/zh-Hans/docs/quickstart",
  text: "https://www.agnes-ai.cn/zh-Hans/docs/agnes-30-flash",
  image: "https://www.agnes-ai.cn/zh-Hans/docs/agnes-image-25-flash",
  video: "https://www.agnes-ai.cn/zh-Hans/docs/agnes-video-25-flash",
} as const;

export const MODELS = {
  text: "agnes-3.0-flash",
  image: "agnes-image-2.5-flash",
  video: "agnes-video-2.5-flash",
} as const;

/** Official max output tokens for agnes-3.0-flash. */
export const MAX_TEXT_OUTPUT_TOKENS = 65536;

export const IMAGE_SIZES = ["1K", "2K", "3K", "4K"] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];

export const IMAGE_RATIOS = [
  "1:1",
  "3:4",
  "4:3",
  "16:9",
  "9:16",
  "2:3",
  "3:2",
  "21:9",
] as const;
export type ImageRatio = (typeof IMAGE_RATIOS)[number];

export const VIDEO_RATIOS = [
  "9:16",
  "3:4",
  "1:1",
  "4:3",
  "16:9",
  "21:9",
] as const;
export type VideoRatio = (typeof VIDEO_RATIOS)[number];

export const VIDEO_SECONDS = [
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
] as const;
export type VideoSeconds = (typeof VIDEO_SECONDS)[number];

export const VIDEO_MODES = ["text", "keyframe"] as const;
export type VideoMode = (typeof VIDEO_MODES)[number];
/** Runtime submission mode, including "reference" for text mode with reference media. */
export type VideoModeKey = VideoMode | "reference";

export const VIDEO_MODE_LABELS: Record<VideoModeKey, string> = {
  text: "文生 / 参考",
  keyframe: "首尾帧",
  reference: "参考生成",
};

export const VIDEO_SUBMITTED_MODE_LABELS: Record<VideoModeKey, string> = {
  text: "文生视频",
  keyframe: "首尾帧",
  reference: "参考生成",
};

/** Output pixel sizes documented for agnes-image-2.5-flash. */
export const IMAGE_OUTPUT_SIZES: Record<
  ImageRatio,
  Record<ImageSize, string>
> = {
  "1:1": {
    "1K": "1024×1024",
    "2K": "2048×2048",
    "3K": "3072×3072",
    "4K": "4096×4096",
  },
  "3:4": {
    "1K": "864×1152",
    "2K": "1728×2304",
    "3K": "2592×3456",
    "4K": "3456×4608",
  },
  "4:3": {
    "1K": "1152×864",
    "2K": "2304×1728",
    "3K": "3456×2592",
    "4K": "4608×3456",
  },
  "16:9": {
    "1K": "1312×736",
    "2K": "2624×1472",
    "3K": "3936×2208",
    "4K": "5248×2944",
  },
  "9:16": {
    "1K": "736×1312",
    "2K": "1472×2624",
    "3K": "2208×3936",
    "4K": "2944×5248",
  },
  "2:3": {
    "1K": "832×1248",
    "2K": "1664×2496",
    "3K": "2496×3744",
    "4K": "3328×4992",
  },
  "3:2": {
    "1K": "1248×832",
    "2K": "2496×1664",
    "3K": "3744×2496",
    "4K": "4992×3328",
  },
  "21:9": {
    "1K": "1568×672",
    "2K": "3136×1344",
    "3K": "4704×2016",
    "4K": "6272×2688",
  },
};

/** Documented 720P output pixel sizes for agnes-video-2.5-flash. */
export const VIDEO_OUTPUT_SIZES: Record<VideoRatio, string> = {
  "21:9": "1680×720",
  "16:9": "1280×704",
  "4:3": "960×720",
  "1:1": "720×720",
  "3:4": "720×960",
  "9:16": "720×1280",
};

export const API_KEY_STORAGE_KEY = "mcyin:apiKey";
export const SESSION_API_KEY_STORAGE_KEY = "mcyin:sessionApiKey";
export const ONBOARDING_DISMISSED_KEY = "mcyin:onboardingDismissed";

/** Palette sampled from the supplied theme reference image. */
export const THEME_PALETTE = [
  { hex: "#FAD551", name: "夹克琥珀", role: "主色" },
  { hex: "#DA8353", name: "暖陶橙", role: "辅色" },
  { hex: "#FECDA5", name: "蜜桃肤色", role: "高光" },
  { hex: "#1D1919", name: "炭黑", role: "表面" },
  { hex: "#0C0A0B", name: "曜石黑", role: "背景" },
  { hex: "#FFF7EC", name: "暖白", role: "文字" },
] as const;

export const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_REF_IMAGES = 5;
export const MAX_VIDEO_REF_AUDIOS = 3;

export type PromptTemplate = {
  id: string;
  title: string;
  description: string;
  prompt: string;
};

export const PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: "cinematic",
    title: "电影感画面",
    description: "主体、环境、光影与镜头运动",
    prompt:
      "写一段电影感画面描述：明确主体、环境、时间与天气、光线方向、色彩氛围和镜头运动，语言凝练有画面感。",
  },
  {
    id: "poster",
    title: "产品海报",
    description: "产品图 + 标题 + 卖点排版",
    prompt:
      "为产品设计一张商业海报：画面主体居中，背景干净有质感，预留标题与卖点排版空间，光线柔和，色彩高级。",
  },
  {
    id: "character",
    title: "角色三视图",
    description: "正面 / 侧面 / 背面设定",
    prompt:
      "生成同一角色的三视图设定：正面、侧面、背面等比例排列，白色背景，服装与配饰细节清晰一致。",
  },
  {
    id: "storyboard",
    title: "分镜脚本",
    description: "按镜头拆解短视频脚本",
    prompt:
      "把主题拆解为 4-6 个分镜：每个镜头写明景别、画面内容、镜头运动、时长与转场，整体风格统一。",
  },
  {
    id: "video-motion",
    title: "视频运镜",
    description: "描述动作与运镜方式",
    prompt:
      "描述一段 5 秒视频的画面：主体动作、环境氛围、镜头运动（推 / 拉 / 摇 / 移 / 跟）以及光线变化。",
  },
  {
    id: "rewrite",
    title: "文案润色",
    description: "把草稿改写得更精炼",
    prompt:
      "把上游内容改写为更精炼、更有画面感的中文文案，保留关键信息，去掉重复和口语化表达。",
  },
];
