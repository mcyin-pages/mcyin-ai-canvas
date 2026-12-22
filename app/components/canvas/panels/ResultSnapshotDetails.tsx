import { truncate } from "../../../lib/utils";

export type ResultSnapshot = Record<string, unknown>;

const LABELS: Record<string, string> = {
  model: "模型",
  prompt: "提示词",
  thinking: "深度思考",
  maxTokens: "输出上限",
  contextTexts: "上下文",
  imageUrls: "参考图片",
  refImages: "参考图片",
  size: "尺寸",
  ratio: "比例",
  mode: "模式",
  seconds: "时长",
  aspectRatio: "画幅",
  firstFrame: "首帧",
  lastFrame: "尾帧",
  submittedAt: "提交时间",
};

function displayValue(key: string, value: unknown): string {
  if (key === "submittedAt" && typeof value === "number") {
    return new Date(value).toLocaleString("zh-CN");
  }
  if (Array.isArray(value)) return `${value.length} 项`;
  if (typeof value === "boolean") return value ? "开启" : "关闭";
  if (typeof value === "string") {
    if (value.startsWith("data:"))
      return `Data URI（${value.length.toLocaleString("zh-CN")} 字符）`;
    return truncate(value.replace(/^https?:\/\//, ""), 100);
  }
  return String(value);
}

export function ResultSnapshotDetails({
  snapshot,
}: {
  snapshot: ResultSnapshot | null;
}) {
  const entries = Object.entries(snapshot ?? {}).filter(
    ([, value]) =>
      value !== undefined &&
      value !== null &&
      value !== "" &&
      (!Array.isArray(value) || value.length > 0),
  );
  if (entries.length === 0) return null;
  return (
    <details className="rounded-lg border border-ink-700/70 bg-ink-900/35 px-2.5 py-2 text-[10.5px] text-sand-400">
      <summary className="focus-ring cursor-pointer rounded font-medium text-sand-300">
        结果提交快照
      </summary>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 border-t border-ink-700/60 pt-2">
        {entries.map(([key, value]) => (
          <div key={key} className="col-span-2 grid grid-cols-subgrid gap-x-3">
            <dt className="shrink-0 text-sand-500">{LABELS[key] ?? key}</dt>
            <dd className="min-w-0 text-right break-words text-sand-300">
              {displayValue(key, value)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[9.5px] leading-relaxed text-sand-500">
        这是已保存结果的提交参数，不随当前未运行的编辑变化。
      </p>
    </details>
  );
}
