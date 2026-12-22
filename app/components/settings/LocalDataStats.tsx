/** Summary grid for local browser data counts and storage estimate. */
export function LocalDataStats({
  ready,
  projectCount,
  assetCount,
  promptCount,
  storageUsage,
}: {
  ready: boolean;
  projectCount: number;
  assetCount: number | null;
  promptCount: number | null;
  storageUsage: string;
}) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
        <dt className="text-[11px] text-sand-500">画布数量</dt>
        <dd
          className="mt-1 font-display text-xl font-semibold text-cream"
          data-testid="settings-project-count"
        >
          {ready ? projectCount : "…"}
        </dd>
      </div>
      <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
        <dt className="text-[11px] text-sand-500">素材库数量</dt>
        <dd
          className="mt-1 font-display text-xl font-semibold text-cream"
          data-testid="settings-asset-count"
        >
          {assetCount ?? "…"}
        </dd>
      </div>
      <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
        <dt className="text-[11px] text-sand-500">提示词数量</dt>
        <dd
          className="mt-1 font-display text-xl font-semibold text-cream"
          data-testid="settings-prompt-count"
        >
          {promptCount ?? "…"}
        </dd>
      </div>
      <div className="rounded-xl border border-ink-700/75 bg-ink-900/55 px-4 py-3">
        <dt className="text-[11px] text-sand-500">浏览器存储占用估算</dt>
        <dd
          className="mt-1 truncate text-[13px] font-semibold text-cream"
          title={storageUsage}
        >
          {storageUsage}
        </dd>
      </div>
    </dl>
  );
}
