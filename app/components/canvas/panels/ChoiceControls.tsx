import type { ReactNode } from "react";
import { cx } from "../../../lib/utils";

function RatioIcon({ ratio }: { ratio: string }) {
  const [rawW, rawH] = ratio.split(":").map((part) => Number(part));
  const w = rawW > 0 ? rawW : 1;
  const h = rawH > 0 ? rawH : 1;
  const max = 17;
  let boxW = max;
  let boxH = max;
  if (w >= h) {
    boxH = Math.max(6, Math.round((max * h) / w));
  } else {
    boxW = Math.max(6, Math.round((max * w) / h));
  }
  const x = (18 - boxW) / 2;
  const y = (18 - boxH) / 2;
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x={x + 0.65}
        y={y + 0.65}
        width={boxW - 1.3}
        height={boxH - 1.3}
        rx="1.7"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </svg>
  );
}

export function RatioPicker<T extends string>({
  label = "比例",
  value,
  options,
  onChange,
  ariaLabel,
  testId,
}: {
  label?: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
  ariaLabel: string;
  testId: string;
}) {
  return (
    <div>
      <div className="mb-1 text-[10.5px] font-medium text-sand-400">
        {label}
      </div>
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        data-testid={testId}
        className="grid gap-1 rounded-[18px] border border-ink-700/70 bg-ink-900/70 p-1.5"
        style={{
          gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        }}
      >
        {options.map((option) => {
          const selected = option === value;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={option}
              title={option}
              data-testid={`${testId}-${option}`}
              onClick={() => onChange(option)}
              className={cx(
                "focus-ring flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 pt-2 pb-1.5 text-[10.5px] font-medium transition",
                selected
                  ? "bg-ink-750/90 text-sand-100 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09),0_6px_18px_-10px_rgba(0,0,0,0.8)]"
                  : "text-sand-400 hover:bg-white/[0.04] hover:text-sand-100",
              )}
            >
              <RatioIcon ratio={option} />
              <span className="leading-none">{option}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SegmentedChoice<T extends string>({
  label,
  headerRight,
  value,
  options,
  onChange,
  ariaLabel,
  testId,
  formatOption,
}: {
  label?: string;
  headerRight?: ReactNode;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
  ariaLabel: string;
  testId: string;
  formatOption?: (value: T) => string;
}) {
  return (
    <div>
      {label || headerRight ? (
        <div className="mb-1 flex items-center justify-between gap-2">
          {label ? (
            <span className="text-[10.5px] font-medium text-sand-400">
              {label}
            </span>
          ) : (
            <span />
          )}
          {headerRight}
        </div>
      ) : null}
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        data-testid={testId}
        className="grid gap-1 rounded-[16px] border border-ink-700/70 bg-ink-900/70 p-1"
        style={{
          gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        }}
      >
        {options.map((option) => {
          const selected = option === value;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={formatOption ? formatOption(option) : option}
              data-testid={`${testId}-${option}`}
              onClick={() => onChange(option)}
              className={cx(
                "focus-ring h-9 rounded-xl px-2 text-[11.5px] font-medium transition",
                selected
                  ? "bg-ink-750/90 text-sand-100 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_6px_18px_-12px_rgba(0,0,0,0.8)]"
                  : "text-sand-400 hover:bg-white/[0.04] hover:text-sand-100",
              )}
            >
              {formatOption ? formatOption(option) : option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DurationSlider({
  label = "时长",
  headerRight,
  value,
  min,
  max,
  tickValues,
  onChange,
  ariaLabel,
  testId,
  valueTestId,
}: {
  label?: string;
  headerRight?: ReactNode;
  value: number;
  min: number;
  max: number;
  tickValues?: number[];
  onChange: (value: number) => void;
  ariaLabel: string;
  testId: string;
  valueTestId?: string;
}) {
  const ticks = tickValues?.length ? tickValues : [min, max];
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium text-sand-400">{label}</span>
        {headerRight}
      </div>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <input
            type="range"
            min={min}
            max={max}
            step={1}
            value={value}
            onChange={(event) => onChange(Number(event.target.value))}
            aria-label={ariaLabel}
            aria-valuetext={`${value} 秒`}
            data-testid={testId}
            className="duration-slider w-full"
          />
          <div className="mt-1 flex justify-between px-0.5 text-[10px] text-sand-500">
            {ticks.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>
        </div>
        <div
          data-testid={valueTestId}
          className="flex h-10 w-14 shrink-0 items-center justify-center gap-1 rounded-xl border border-ink-700/80 bg-ink-900/70"
        >
          <span className="text-[13px] font-semibold text-sand-100">
            {value}
          </span>
          <span className="text-[10px] text-sand-500">s</span>
        </div>
      </div>
    </div>
  );
}
