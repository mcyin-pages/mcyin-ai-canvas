import { Trash2 } from "lucide-react";
import { Button } from "../ui/Button";

/** Destructive local-data actions: clear all projects and reset storage. */
export function LocalDataDangerZone({
  ready,
  hasAnyLocalData,
  cleaning,
  resetting,
  onRequestClear,
  onRequestReset,
}: {
  ready: boolean;
  hasAnyLocalData: boolean;
  cleaning: boolean;
  resetting: boolean;
  onRequestClear: () => void;
  onRequestReset: () => void;
}) {
  return (
    <>
      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-red-400/15 bg-red-500/[0.04] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-[12.5px] font-medium text-sand-100">清空全部画布</div>
          <p className="mt-0.5 text-[11.5px] text-sand-500">永久删除当前浏览器里的所有画布与素材，操作不可恢复。</p>
        </div>
        <Button
          variant="danger"
          size="sm"
          leftIcon={<Trash2 size={13} />}
          disabled={!ready || !hasAnyLocalData}
          onClick={onRequestClear}
          data-testid="settings-clear-projects"
        >
          清空全部画布
        </Button>
      </div>

      <div
        className="mt-4 flex flex-col gap-3 rounded-xl border border-red-400/15 bg-red-500/[0.04] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        data-testid="settings-reset-storage-panel"
      >
        <div>
          <div className="text-[12.5px] font-medium text-sand-100">重置本地存储</div>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-sand-500">
            删除全部画布、素材与本地缓存并重建 IndexedDB 数据库，彻底释放剩余占用；API Key 与主题设置会保留。
          </p>
        </div>
        <Button
          variant="danger"
          size="sm"
          loading={resetting}
          disabled={cleaning}
          onClick={onRequestReset}
          data-testid="settings-reset-storage"
        >
          重置本地存储
        </Button>
      </div>
    </>
  );
}