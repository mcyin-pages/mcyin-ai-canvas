import type { ReactNode } from "react";
import { Eraser } from "lucide-react";
import { Button } from "../ui/Button";

export type StorageCleanupStat = {
  label: string;
  value: ReactNode;
  valueTestId?: string;
};

/** Shared layout for the canvas and asset cleanup cards. */
export function StorageCleanupCard({
  title,
  description,
  testId,
  stats,
  summary,
  summaryTestId,
  summaryTone = "muted",
  analyzing,
  analyzingText,
  unavailableText = "无法读取本地存储明细。",
  canCleanup,
  cleaning,
  cleanupLabel,
  cleanupTestId,
  onCleanup,
}: {
  title: string;
  description: string;
  testId: string;
  stats: StorageCleanupStat[] | null;
  summary: string | null;
  summaryTestId: string;
  summaryTone?: "success" | "muted" | "warning";
  analyzing: boolean;
  analyzingText: string;
  unavailableText?: string;
  canCleanup: boolean;
  cleaning: boolean;
  cleanupLabel: string;
  cleanupTestId: string;
  onCleanup: () => void;
}) {
  const summaryClass =
    summaryTone === "success"
      ? "text-emerald-300"
      : summaryTone === "warning"
        ? "text-amber-300"
        : "text-sand-500";

  return (
    <div
      className="mt-4 rounded-xl border border-ink-700/75 bg-ink-900/40 px-4 py-4"
      data-testid={testId}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Eraser size={14} className="text-brand-300" />
            <div className="text-[12.5px] font-medium text-sand-100">
              {title}
            </div>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-sand-500">
            {description}
          </p>

          {stats && summary !== null ? (
            <>
              <div className="mt-3 grid gap-2 text-[11.5px] sm:grid-cols-3">
                {stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-ink-700/70 bg-ink-950/35 px-3 py-2"
                  >
                    <div className="text-sand-500">{stat.label}</div>
                    <div
                      className="mt-0.5 font-medium text-sand-200"
                      data-testid={stat.valueTestId}
                    >
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
              <p
                className={`mt-2.5 text-[11.5px] ${summaryClass}`}
                data-testid={summaryTestId}
              >
                {summary}
              </p>
            </>
          ) : (
            <p className="mt-2.5 text-[11.5px] text-sand-500">
              {analyzing ? analyzingText : unavailableText}
            </p>
          )}
        </div>
        <div className="shrink-0">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Eraser size={13} />}
            loading={cleaning}
            disabled={analyzing || !stats || !canCleanup}
            onClick={onCleanup}
            data-testid={cleanupTestId}
          >
            {cleanupLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
