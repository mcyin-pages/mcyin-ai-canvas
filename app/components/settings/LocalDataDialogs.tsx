import { ConfirmDialog } from "../ui/ConfirmDialog";
import { formatBytes } from "../../lib/format";

/** Confirmation dialogs for clearing all projects, cleaning storage and resetting storage. */
export function LocalDataDialogs({
  confirmClear,
  clearing,
  onCloseClear,
  onConfirmClear,
  metasCount,
  assetCount,
  confirmCleanup,
  cleaning,
  onCloseCleanup,
  onConfirmCleanup,
  cleanableParts,
  cleanableBytes,
  confirmReset,
  resetting,
  onCloseReset,
  onConfirmReset,
}: {
  confirmClear: boolean;
  clearing: boolean;
  onCloseClear: () => void;
  onConfirmClear: () => void;
  metasCount: number;
  assetCount: number;
  confirmCleanup: boolean;
  cleaning: boolean;
  onCloseCleanup: () => void;
  onConfirmCleanup: () => void;
  cleanableParts: string[];
  cleanableBytes: number;
  confirmReset: boolean;
  resetting: boolean;
  onCloseReset: () => void;
  onConfirmReset: () => void;
}) {
  return (
    <>
      <ConfirmDialog
        open={confirmClear}
        title="清空全部画布数据？"
        description={
          <>
            将永久删除当前浏览器中保存的全部{" "}
            <span className="font-medium text-cream">{metasCount}</span> 张画布
            {assetCount > 0 ? (
              <>
                {" "}及 <span className="font-medium text-cream">{assetCount}</span> 个素材库素材
              </>
            ) : null}
            ，包含节点与生成结果。
            <span className="mt-2 block text-sand-500">此操作不可恢复，API Key 不会被一并清除。</span>
          </>
        }
        confirmLabel="确认清空"
        danger
        loading={clearing}
        onClose={() => {
          if (!clearing) onCloseClear();
        }}
        onConfirm={onConfirmClear}
        testId="clear-all-projects-dialog"
      />

      <ConfirmDialog
        open={confirmCleanup}
        title="清理浏览器存储？"
        description={
          <>
            {cleanableParts.length > 0 ? (
              <>
                将清理 <span className="font-medium text-cream">{cleanableParts.join("、")}</span>
                {cleanableBytes > 0 ? (
                  <>
                    ，预计释放约 <span className="font-medium text-cream">{formatBytes(cleanableBytes)}</span>
                  </>
                ) : null}
                。
              </>
            ) : (
              "将清理冗余的素材与缓存。"
            )}
            <span className="mt-2 block text-sand-500">
              未被引用的素材库素材会被删除，仍被画布使用的素材和所有画布都会保留；此操作不可撤销。
            </span>
          </>
        }
        confirmLabel="确认清理"
        loading={cleaning}
        onClose={() => {
          if (!cleaning) onCloseCleanup();
        }}
        onConfirm={onConfirmCleanup}
        testId="cleanup-storage-dialog"
      />

      <ConfirmDialog
        open={confirmReset}
        title="重置浏览器本地存储？"
        description={
          <>
            将永久删除当前浏览器里的全部{" "}
            <span className="font-medium text-cream">{metasCount || 0}</span> 张画布和素材，并重建 IndexedDB 数据库以释放剩余占用。
            <span className="mt-2 block text-sand-500">此操作不可恢复；API Key 与主题设置会保留。</span>
          </>
        }
        confirmLabel="确认重置"
        danger
        loading={resetting}
        onClose={() => {
          if (!resetting) onCloseReset();
        }}
        onConfirm={onConfirmReset}
        testId="reset-storage-dialog"
      />
    </>
  );
}