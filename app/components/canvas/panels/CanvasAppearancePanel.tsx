import {
  CircleDot,
  Eraser,
  Grid2x2,
  Info,
  Moon,
  Square,
  Sun,
} from "lucide-react";
import type {
  CanvasBackgroundMode,
  CanvasTheme,
  ProjectSettings,
} from "../../../lib/types";
import { cx } from "../../../lib/utils";

const backgroundOptions: Array<{
  value: CanvasBackgroundMode;
  label: string;
  icon: typeof CircleDot;
}> = [
  { value: "dots", label: "点", icon: CircleDot },
  { value: "lines", label: "线", icon: Grid2x2 },
  { value: "blank", label: "空白", icon: Square },
];

const themeOptions: Array<{
  value: CanvasTheme;
  label: string;
  icon: typeof Sun;
}> = [
  { value: "dark", label: "深色", icon: Moon },
  { value: "light", label: "浅色", icon: Sun },
];

export function CanvasAppearancePanel({
  settings,
  onUpdate,
  onClearCanvas,
}: {
  settings: Required<ProjectSettings>;
  onUpdate: (patch: Partial<ProjectSettings>) => void;
  onClearCanvas: () => void;
}) {
  return (
    <div
      data-canvas-appearance
      className="w-[248px] rounded-xl border border-ink-600/90 bg-ink-850/95 p-2.5 text-sand-200 shadow-[0_22px_60px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl"
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="px-1 pb-2 text-[12px] font-semibold text-sand-100">
        画布外观
      </div>

      <div className="px-1 pb-1.5 text-[10.5px] font-medium text-sand-500">
        主题模式
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-ink-900/70 p-1">
        {themeOptions.map(({ value, label, icon: Icon }) => {
          const active = settings.theme === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => onUpdate({ theme: value })}
              data-testid={`theme-${value}`}
              className={cx(
                "focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-[11.5px] transition",
                active
                  ? "appearance-option-active font-semibold"
                  : "text-sand-400 hover:text-sand-100",
              )}
            >
              <Icon size={13} />
              {label}
            </button>
          );
        })}
      </div>

      <div className="mt-3 px-1 pb-1.5 text-[10.5px] font-medium text-sand-500">
        网格样式
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-ink-900/70 p-1">
        {backgroundOptions.map(({ value, label, icon: Icon }) => {
          const active = settings.backgroundMode === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => onUpdate({ backgroundMode: value })}
              data-testid={`background-${value}`}
              className={cx(
                "focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-[11.5px] transition",
                active
                  ? "appearance-option-active font-semibold"
                  : "text-sand-400 hover:text-sand-100",
              )}
            >
              <Icon size={13} />
              {label}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-lg px-1.5 py-1">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-sand-400">
          <Info size={13} />
          显示图片信息
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.showImageInfo}
          aria-label="显示图片信息"
          onClick={() => onUpdate({ showImageInfo: !settings.showImageInfo })}
          data-testid="toggle-image-info"
          className={cx(
            "focus-ring relative h-5 w-9 shrink-0 rounded-full border transition",
            settings.showImageInfo
              ? "border-brand-300/60 bg-brand-300/30"
              : "border-ink-600 bg-ink-800",
          )}
        >
          <span
            className={cx(
              "absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-brand-300 transition-all",
              settings.showImageInfo ? "left-[18px]" : "left-[3px] bg-sand-400",
            )}
          />
        </button>
      </div>

      <div className="my-2 h-px bg-ink-700/80" />

      <button
        type="button"
        onClick={onClearCanvas}
        data-testid="clear-canvas"
        className="focus-ring inline-flex h-8 w-full items-center gap-2 rounded-lg px-2 text-[11.5px] text-red-300 transition hover:bg-red-500/12 hover:text-red-200"
      >
        <Eraser size={13} />
        清空画布
      </button>
    </div>
  );
}
