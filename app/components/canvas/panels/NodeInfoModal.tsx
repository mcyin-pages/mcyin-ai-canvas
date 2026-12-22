import { useEffect, useMemo, useState } from "react";
import type { CanvasNode } from "../../../lib/types";
import { getNodeTitle } from "../../../lib/graph";
import { nodeHeight, nodeWidth } from "../../../lib/groups";
import { cx } from "../../../lib/utils";
import { Modal } from "../../ui/Modal";

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-3">
      <span className="text-sand-500">{label}</span>
      <span className="min-w-0 break-words whitespace-pre-wrap text-sand-100">
        {value}
      </span>
    </div>
  );
}

export function NodeInfoModal({
  node,
  onClose,
}: {
  node: CanvasNode | null;
  onClose: () => void;
}) {
  const [view, setView] = useState<"info" | "json">("info");

  useEffect(() => {
    if (node) setView("info");
  }, [node?.id]);

  const json = useMemo(() => {
    if (!node) return "";
    return JSON.stringify(
      node,
      (_key, value) => {
        if (typeof value === "string" && value.startsWith("data:image/")) {
          return `[image data ${value.length} chars]`;
        }
        return value;
      },
      2,
    );
  }, [node]);

  const data = node?.data as Record<string, unknown> | undefined;

  return (
    <Modal
      open={Boolean(node)}
      onClose={onClose}
      size="md"
      title="节点信息"
      subtitle={node ? getNodeTitle(node.type ?? "note", node.data) : undefined}
      testId="node-info-modal"
    >
      {node && (
        <div className="space-y-3">
          <div className="flex items-center gap-1 rounded-lg border border-ink-700/80 bg-ink-900/60 p-1">
            {(["info", "json"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setView(item)}
                className={cx(
                  "focus-ring h-7 flex-1 rounded-md text-[11.5px] font-medium transition",
                  view === item
                    ? "bg-brand-300/15 text-brand-200"
                    : "text-sand-400 hover:text-sand-100",
                )}
              >
                {item === "info" ? "信息" : "JSON"}
              </button>
            ))}
          </div>
          {view === "info" ? (
            <div className="max-h-[52vh] space-y-2.5 overflow-y-auto rounded-xl border border-ink-700/80 bg-ink-900/45 p-3.5 text-[12.5px]">
              <InfoRow label="ID" value={node.id} />
              <InfoRow
                label="名称"
                value={getNodeTitle(node.type ?? "note", node.data)}
              />
              <InfoRow label="类型" value={node.type ?? "note"} />
              <InfoRow
                label="尺寸"
                value={`${Math.round(nodeWidth(node))} × ${Math.round(nodeHeight(node))}`}
              />
              <InfoRow
                label="位置"
                value={`${Math.round(node.position.x)}, ${Math.round(node.position.y)}`}
              />
              {typeof data?.status === "string" && (
                <InfoRow label="状态" value={data.status} />
              )}
              {typeof data?.prompt === "string" && data.prompt.trim() && (
                <InfoRow label="提示词" value={data.prompt} />
              )}
              {typeof data?.content === "string" && data.content.trim() && (
                <InfoRow label="内容" value={data.content} />
              )}
              {typeof data?.videoId === "string" && (
                <InfoRow label="任务 ID" value={data.videoId} />
              )}
              {typeof data?.error === "string" && data.error && (
                <div className="rounded-lg border border-red-400/25 bg-red-500/[0.06] p-2.5 text-red-200">
                  {data.error}
                </div>
              )}
            </div>
          ) : (
            <pre className="max-h-[52vh] overflow-auto rounded-xl border border-ink-700/80 bg-ink-900/60 p-3.5 text-[11.5px] leading-5 text-sand-200 select-text">
              {json}
            </pre>
          )}
        </div>
      )}
    </Modal>
  );
}
