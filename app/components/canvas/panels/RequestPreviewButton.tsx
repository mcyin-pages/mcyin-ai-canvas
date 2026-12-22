import { Code } from "lucide-react";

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
