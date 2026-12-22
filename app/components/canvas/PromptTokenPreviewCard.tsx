import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { TokenPreview } from "../../lib/prompt-model";
import { cx } from "../../lib/utils";

export type HoveredPromptToken = {
  preview: TokenPreview;
  rect: { left: number; top: number; bottom: number; right: number };
};

function tooltipStyleFor(rect: HoveredPromptToken["rect"]): CSSProperties {
  const viewportWidth =
    typeof window === "undefined" ? 1024 : window.innerWidth;
  const viewportHeight =
    typeof window === "undefined" ? 768 : window.innerHeight;
  const width = Math.min(292, viewportWidth - 16);
  const left = Math.max(8, Math.min(rect.left, viewportWidth - width - 8));
  const placeAbove = viewportHeight - rect.bottom < 230 && rect.top > 230;
  return placeAbove
    ? {
        left,
        bottom: viewportHeight - rect.top + 8,
        width,
        maxWidth: viewportWidth - 16,
      }
    : { left, top: rect.bottom + 8, width, maxWidth: viewportWidth - 16 };
}

export function PromptTokenPreviewCard({
  nodeId,
  token,
}: {
  nodeId: string;
  token: HoveredPromptToken;
}) {
  if (typeof document === "undefined") return null;
  const { preview } = token;
  return createPortal(
    <div
      role="tooltip"
      data-testid={`prompt-token-preview-${nodeId}`}
      className="pointer-events-none fixed z-[400] rounded-xl border border-ink-600/90 bg-ink-850/95 p-2.5 text-left text-sand-200 shadow-[0_22px_60px_-18px_rgba(0,0,0,0.75)] backdrop-blur-xl"
      style={tooltipStyleFor(token.rect)}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[11.5px] font-semibold text-sand-100">
            {preview.title}
          </div>
          {preview.subtitle ? (
            <div className="mt-0.5 truncate text-[9.5px] text-sand-500">
              {preview.subtitle}
            </div>
          ) : null}
        </div>
        <span
          className={cx(
            "prompt-token-status shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-medium",
            preview.valid
              ? "prompt-token-status-valid"
              : "prompt-token-status-invalid",
          )}
        >
          {preview.valid ? "生效" : "失效"}
        </span>
      </div>
      {preview.valid ? (
        <>
          {preview.imageUrl ? (
            <div className="mt-2 max-h-[170px] overflow-hidden rounded-lg border border-ink-700 bg-ink-950/70">
              <img
                src={preview.imageUrl}
                alt={preview.title}
                className="max-h-[168px] w-full object-contain"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            </div>
          ) : null}
          {preview.text ? (
            <div className="mt-2 max-h-[150px] overflow-y-auto text-[10.5px] leading-relaxed break-words whitespace-pre-wrap text-sand-300">
              {preview.text}
            </div>
          ) : null}
          {!preview.imageUrl && !preview.text ? (
            <p className="mt-2 text-[10.5px] text-sand-500">（暂无内容）</p>
          ) : null}
        </>
      ) : (
        <p className="prompt-token-invalid-reason mt-2 text-[10.5px] leading-relaxed">
          {preview.reason || "该引用当前不会生效。"}
        </p>
      )}
    </div>,
    document.body,
  );
}
