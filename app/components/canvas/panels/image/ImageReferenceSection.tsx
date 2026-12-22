import { cx } from "../../../../lib/utils";
import type { SelfPictureEntry } from "./useImagePanelModel";

/** Self-image reference slots for the image node (main image and uploaded base). */
export function ImageReferenceSection({
  id,
  entries,
}: {
  id: string;
  entries: SelfPictureEntry[];
}) {
  return (
    <>
      {entries.map((entry) => (
        <div
          key={entry.url}
          data-testid={
            entry.isMain ? `self-picture-${id}` : `self-upload-${id}`
          }
          className={cx(
            "flex items-center gap-2 rounded-lg border px-2 py-1.5",
            entry.isMain
              ? "border-brand-300/25 bg-brand-300/[0.05]"
              : "border-ink-700/80 bg-ink-900/55",
          )}
        >
          <span className="h-8 w-8 shrink-0 overflow-hidden rounded-md border border-ink-600 bg-ink-950">
            <img
              src={entry.previewUrl ?? entry.url}
              alt={entry.label}
              className="h-full w-full object-cover"
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              {entry.pictureNumber > 0 && (
                <span
                  data-testid={
                    entry.isMain
                      ? `self-picture-token-${id}`
                      : `self-upload-token-${id}`
                  }
                  className="shrink-0 rounded-md border border-brand-300/30 bg-brand-300/10 px-1 py-px font-mono text-[9px] font-medium text-brand-200"
                >
                  &lt;Picture {entry.pictureNumber}&gt;
                </span>
              )}
              <span className="truncate text-[10.5px] font-medium text-sand-200">
                {entry.label}
              </span>
              {entry.active && entry.optional && (
                <span className="shrink-0 rounded-md border border-emerald-400/25 bg-emerald-400/10 px-1 py-px text-[9px] font-medium text-emerald-300">
                  已引用
                </span>
              )}
            </span>
            <span className="mt-0.5 block truncate text-[10px] text-sand-500">
              {entry.hint}
            </span>
          </span>
        </div>
      ))}
    </>
  );
}
