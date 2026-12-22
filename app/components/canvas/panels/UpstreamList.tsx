import { useMemo } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Group,
  Image as ImageIcon,
  StickyNote,
} from "lucide-react";
import type { IncomingSource } from "../../../lib/graph";
import type { ImageNodeData } from "../../../lib/types";
import { getPrimaryImageUrl } from "../../../lib/image-data";
import { cx, truncate } from "../../../lib/utils";
import { useCanvasCommands, useCanvasGraph } from "../CanvasActionsContext";

function SourceIcon({ kind }: { kind: IncomingSource["kind"] }) {
  if (kind === "image") return <ImageIcon size={12} />;
  if (kind === "note") return <StickyNote size={12} />;
  if (kind === "group") return <Group size={12} />;
  return <FileText size={12} />;
}

export function UpstreamList({
  targetId,
  sources,
  pictureUrls,
}: {
  targetId: string;
  sources: IncomingSource[];
  /** Reference image URLs in submission order, matched to <Picture N> tokens. */
  pictureUrls?: string[];
}) {
  const { moveIncomingEdge, focusNode } = useCanvasCommands();
  const { nodes } = useCanvasGraph();
  const pictureNumbersByEdgeId = useMemo(() => {
    const result = new Map<string, number[]>();
    if (!pictureUrls?.length) return result;
    const numberByUrl = new Map<string, number>();
    pictureUrls.forEach((rawUrl, index) => {
      const url = rawUrl.trim();
      if (url && !numberByUrl.has(url)) numberByUrl.set(url, index + 1);
    });
    if (numberByUrl.size === 0) return result;
    for (const source of sources) {
      const urls: string[] = [];
      if (source.kind === "image") {
        const url = getPrimaryImageUrl(
          source.node.data as ImageNodeData,
        )?.trim();
        if (url) urls.push(url);
      } else if (source.kind === "group") {
        for (const member of nodes) {
          if (member.type !== "image") continue;
          if ((member.data as { groupId?: string }).groupId !== source.node.id)
            continue;
          const url = getPrimaryImageUrl(member.data as ImageNodeData)?.trim();
          if (url) urls.push(url);
        }
      }
      const numbers = Array.from(
        new Set(
          urls
            .map((url) => numberByUrl.get(url))
            .filter((value): value is number => typeof value === "number"),
        ),
      );
      if (numbers.length) result.set(source.edgeId, numbers);
    }
    return result;
  }, [pictureUrls, sources, nodes]);
  if (!sources.length) return null;

  return (
    <div className="space-y-1.5" data-testid={`upstream-list-${targetId}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium text-sand-400">
          上游输入（按提交顺序）
        </span>
        <span className="text-[10px] text-sand-500">{sources.length} 项</span>
      </div>
      <div className="space-y-1">
        {sources.map((source, index) => {
          const pictureNumbers =
            pictureNumbersByEdgeId.get(source.edgeId) ?? [];
          const previewText = source.previewText
            ? truncate(source.previewText, 64)
            : source.kind === "group"
              ? `分组 · ${source.memberCount ?? 0} 个节点`
              : "（暂无内容）";
          return (
            <div
              key={source.edgeId}
              data-testid={`upstream-item-${targetId}-${index}`}
              className="flex items-center gap-2 rounded-lg border border-ink-700/80 bg-ink-900/55 px-2 py-1.5"
            >
              <button
                type="button"
                onClick={() => focusNode(source.node.id)}
                title="点击定位到该上游节点"
                className="focus-ring flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                {source.previewImage ? (
                  <span className="h-8 w-8 shrink-0 overflow-hidden rounded-md border border-ink-600 bg-ink-950">
                    <img
                      src={source.previewImage}
                      alt={source.title}
                      className="h-full w-full object-cover"
                    />
                  </span>
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-ink-600 bg-ink-850 text-sand-400">
                    <SourceIcon kind={source.kind} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="shrink-0 font-mono text-[9.5px] text-sand-500">
                      #{index + 1}
                    </span>
                    {pictureNumbers.map((number) => (
                      <span
                        key={number}
                        data-testid={`upstream-picture-${targetId}-${index}-${number}`}
                        className="shrink-0 rounded-md border border-brand-300/30 bg-brand-300/10 px-1 py-px font-mono text-[9px] font-medium text-brand-200"
                      >
                        &lt;Picture {number}&gt;
                      </span>
                    ))}
                    <span className="truncate text-[10.5px] font-medium text-sand-200">
                      {source.title}
                    </span>
                  </span>
                  <span
                    className="mt-0.5 block truncate text-[10px] text-sand-500"
                    title={source.previewText}
                  >
                    {previewText}
                  </span>
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => moveIncomingEdge(targetId, source.edgeId, -1)}
                  aria-label={`上移第 ${index + 1} 个上游输入`}
                  title="上移"
                  data-testid={`upstream-up-${targetId}-${index}`}
                  className={cx(
                    "focus-ring flex h-6 w-6 items-center justify-center rounded-md text-sand-400 transition hover:bg-ink-750 hover:text-brand-200 disabled:cursor-not-allowed disabled:opacity-30",
                  )}
                >
                  <ChevronUp size={12} />
                </button>
                <button
                  type="button"
                  disabled={index === sources.length - 1}
                  onClick={() => moveIncomingEdge(targetId, source.edgeId, 1)}
                  aria-label={`下移第 ${index + 1} 个上游输入`}
                  title="下移"
                  data-testid={`upstream-down-${targetId}-${index}`}
                  className="focus-ring flex h-6 w-6 items-center justify-center rounded-md text-sand-400 transition hover:bg-ink-750 hover:text-brand-200 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronDown size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
