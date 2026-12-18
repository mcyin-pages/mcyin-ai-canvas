import { useEffect, useMemo, useState } from "react";
import { Check, Code, Copy } from "lucide-react";
import { buildRequestPreview } from "../../../lib/request-preview";
import { copyText } from "../../../lib/utils";
import { useToast } from "../../../context/ToastContext";
import { Modal } from "../../ui/Modal";
import { Button } from "../../ui/Button";
import { useCanvasGraph } from "../CanvasActionsContext";

function sanitizeForDisplay(value: unknown): unknown {
  if (typeof value === "string") {
    if (value.startsWith("data:")) {
      return `${value.slice(0, 48)}…（已省略 ${value.length} 字符）`;
    }
    if (value.length > 600) {
      return `${value.slice(0, 600)}…（已省略 ${value.length - 600} 字符）`;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(sanitizeForDisplay);
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] = sanitizeForDisplay(item);
    }
    return output;
  }
  return value;
}

export function RequestPreviewButton({
  nodeId,
  onClick,
}: {
  nodeId: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={`preview-request-${nodeId}`}
      title="预览将要发送的请求体"
      className="focus-ring inline-flex h-6 items-center gap-1 rounded-md border border-ink-600 bg-ink-900/70 px-1.5 text-[10px] text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
    >
      <Code size={11} />
      请求体
    </button>
  );
}

export function RequestPreviewModal({
  nodeId,
  onClose,
}: {
  nodeId: string | null;
  onClose: () => void;
}) {
  const { nodes, edges } = useCanvasGraph();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [nodeId]);

  const node = nodeId ? nodes.find((item) => item.id === nodeId) ?? null : null;
  const preview = useMemo(
    () => (node ? buildRequestPreview(node, nodes, edges) : null),
    [node, nodes, edges],
  );
  const displayJson = useMemo(() => {
    if (preview?.payload === undefined) return "";
    return JSON.stringify(sanitizeForDisplay(preview.payload), null, 2);
  }, [preview]);

  async function handleCopy() {
    if (!preview || preview.payload === undefined) return;
    const ok = await copyText(JSON.stringify(preview.payload, null, 2));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
      toast("已复制请求体 JSON。", "success");
    } else {
      toast("复制失败，请手动选择文本复制。", "error");
    }
  }

  return (
    <Modal
      open={Boolean(node && preview)}
      onClose={onClose}
      size="lg"
      title="请求体预览"
      subtitle={preview ? `${preview.method} ${preview.endpoint}` : undefined}
      testId="request-preview-modal"
      footer={
        preview?.payload !== undefined ? (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={copied ? <Check size={14} /> : <Copy size={14} />}
            onClick={() => void handleCopy()}
          >
            {copied ? "已复制" : "复制 JSON"}
          </Button>
        ) : undefined
      }
    >
      {preview?.error ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] p-3.5 text-[12.5px] leading-relaxed text-amber-200">
          当前配置无法生成请求：{preview.error}
        </div>
      ) : (
        <pre
          data-testid="request-preview-json"
          className="max-h-[56vh] select-text overflow-auto rounded-xl border border-ink-700/80 bg-ink-900/60 p-3.5 text-[11.5px] leading-5 text-sand-200"
        >
          {displayJson}
        </pre>
      )}
      {preview?.payload !== undefined && (
        <p className="mt-2 text-[10.5px] leading-relaxed text-sand-500">
          预览为实际发送的请求体（超长图片 Data URI 与长文本已省略显示），不包含 API Key。
        </p>
      )}
    </Modal>
  );
}
