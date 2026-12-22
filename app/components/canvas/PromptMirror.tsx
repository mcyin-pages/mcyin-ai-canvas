import type { MouseEvent as ReactMouseEvent, RefObject } from "react";
import { cx } from "../../lib/utils";
import type { PromptSegment } from "../../lib/prompt-model";
import type { OverlayCaret, OverlaySelectionBox } from "./prompt-overlay";
import type { HoveredPromptToken } from "./PromptTokenPreviewCard";

/**
 * Visual overlay rendered behind PromptTextarea: custom selection rectangles,
 * styled @mention / <Picture N> tokens and the custom caret.
 */
export function PromptMirror({
  nodeId,
  visible,
  mirrorContentRef,
  segments,
  selectionBoxes,
  isFocused,
  caret,
  onHoverToken,
  onTokenMouseDown,
}: {
  nodeId: string;
  visible: boolean;
  mirrorContentRef: RefObject<HTMLDivElement | null>;
  segments: PromptSegment[];
  selectionBoxes: OverlaySelectionBox[];
  isFocused: boolean;
  caret: OverlayCaret | null;
  onHoverToken: (token: HoveredPromptToken | null) => void;
  onTokenMouseDown: (
    segment: Extract<PromptSegment, { type: "token" }>,
    event: ReactMouseEvent<HTMLSpanElement>,
  ) => void;
}) {
  if (!visible) return null;
  return (
    <div aria-hidden="true" className="prompt-token-mirror">
      <div ref={mirrorContentRef} className="prompt-token-mirror-content">
        {selectionBoxes.length > 0 ? (
          <div className="prompt-selection-layer">
            {selectionBoxes.map((box, index) => (
              <span
                key={`selection-${index}`}
                className="prompt-selection-rect"
                style={{
                  left: box.left,
                  top: box.top,
                  width: box.width,
                  height: box.height,
                }}
              />
            ))}
          </div>
        ) : null}
        {segments.map((segment, index) => {
          if (segment.type === "text") {
            return (
              <span key={`text-${index}`} data-prompt-seg="text">
                {segment.value}
              </span>
            );
          }
          return (
            <span
              key={`token-${index}`}
              data-prompt-seg={segment.tokenKind}
              data-prompt-start={segment.start}
              data-testid={`prompt-token-${nodeId}-${index}`}
              data-token-kind={segment.tokenKind}
              data-token-valid={segment.preview.valid ? "true" : "false"}
              className={cx(
                "prompt-token pointer-events-auto cursor-help",
                segment.preview.valid
                  ? "prompt-token-valid"
                  : "prompt-token-invalid",
              )}
              onMouseEnter={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                onHoverToken({
                  preview: segment.preview,
                  rect: {
                    left: rect.left,
                    top: rect.top,
                    bottom: rect.bottom,
                    right: rect.right,
                  },
                });
              }}
              onMouseLeave={() => onHoverToken(null)}
              onMouseDown={(event) => onTokenMouseDown(segment, event)}
            >
              {segment.raw}
            </span>
          );
        })}
        {isFocused && caret ? (
          <span
            className="prompt-caret"
            style={{ left: caret.left, top: caret.top, height: caret.height }}
          />
        ) : null}
      </div>
    </div>
  );
}
