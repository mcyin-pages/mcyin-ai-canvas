import { ConfirmDialog } from "../ui/ConfirmDialog";
import { formatBytes } from "../../lib/format";

type CleanupDetailsProps = {
  parts: string[];
  bytes: number;
};

function CleanupDetails({ parts, bytes }: CleanupDetailsProps) {
  if (parts.length === 0) return <>将清理冗余缓存。</>;
  return (
    <>
      将清理 <span className="font-medium text-cream">{parts.join("、")}</span>
      {bytes > 0 ? (
        <>
          ，预计释放约{" "}
          <span className="font-medium text-cream">{formatBytes(bytes)}</span>
        </>
      ) : null}
      。
    </>
  );
}

/** Confirmation dialogs for canvas cleanup, asset cleanup, destructive clears and reset. */
export function LocalDataDialogs(props: {
  confirmClearProjects: boolean;
  clearingProjects: boolean;
  onCloseClearProjects: () => void;
  onConfirmClearProjects: () => void;
  metasCount: number;
  confirmCleanupCanvas: boolean;
  cleaningCanvas: boolean;
  onCloseCleanupCanvas: () => void;
  onConfirmCleanupCanvas: () => void;
  canvasCleanableParts: string[];
  canvasCleanableBytes: number;
  confirmCleanupAssets: boolean;
  cleaningAssets: boolean;
  onCloseCleanupAssets: () => void;
  onConfirmCleanupAssets: () => void;
  assetCleanableParts: string[];
  assetCleanableBytes: number;
  confirmClearAssets: boolean;
  clearingAssets: boolean;
  onCloseClearAssets: () => void;
  onConfirmClearAssets: () => void;
  assetCount: number;
  confirmReset: boolean;
  resetting: boolean;
  onCloseReset: () => void;
  onConfirmReset: () => void;
}) {
  return (
    <>
      <ConfirmDialog
        open={props.confirmClearProjects}
        title="清空全部画布数据？"
        description={
          <>
            将永久删除当前浏览器中保存的全部{" "}
            <span className="font-medium text-cream">{props.metasCount}</span>{" "}
            张画布，包含节点与生成结果。
            <span className="mt-2 block text-sand-500">
              素材库与提示词库会保留；此操作不可恢复，API Key 不会被一并清除。
            </span>
          </>
        }
        confirmLabel="确认清空"
        danger
        loading={props.clearingProjects}
        onClose={() => {
          if (!props.clearingProjects) props.onCloseClearProjects();
        }}
        onConfirm={props.onConfirmClearProjects}
        testId="clear-all-projects-dialog"
      />

      <ConfirmDialog
        open={props.confirmCleanupCanvas}
        title="清理画布冗余？"
        description={
          <>
            <CleanupDetails
              parts={props.canvasCleanableParts}
              bytes={props.canvasCleanableBytes}
            />
            <span className="mt-2 block text-sand-500">
              只清理画布残留缓存、失效元数据、孤立节点分块与浏览器缓存，不会删除任何画布，也不会影响素材库和提示词。
            </span>
          </>
        }
        confirmLabel="确认清理"
        loading={props.cleaningCanvas}
        onClose={() => {
          if (!props.cleaningCanvas) props.onCloseCleanupCanvas();
        }}
        onConfirm={props.onConfirmCleanupCanvas}
        testId="cleanup-canvas-dialog"
      />

      <ConfirmDialog
        open={props.confirmCleanupAssets}
        title="清理素材库？"
        description={
          <>
            <CleanupDetails
              parts={props.assetCleanableParts}
              bytes={props.assetCleanableBytes}
            />
            <span className="mt-2 block text-sand-500">
              未被画布引用的素材与重复素材会被删除，仍被画布使用的素材会保留；画布与提示词不受影响，此操作不可撤销。
            </span>
          </>
        }
        confirmLabel="确认清理"
        loading={props.cleaningAssets}
        onClose={() => {
          if (!props.cleaningAssets) props.onCloseCleanupAssets();
        }}
        onConfirm={props.onConfirmCleanupAssets}
        testId="cleanup-assets-dialog"
      />

      <ConfirmDialog
        open={props.confirmClearAssets}
        title="清空全部素材？"
        description={
          <>
            将永久删除素材库里的全部{" "}
            <span className="font-medium text-cream">{props.assetCount}</span>{" "}
            个素材。
            <span className="mt-2 block text-sand-500">
              若任何素材仍被画布引用，或项目分块扫描不完整，清空会在写入前中止；此操作不可恢复。
            </span>
          </>
        }
        confirmLabel="确认清空"
        danger
        loading={props.clearingAssets}
        onClose={() => {
          if (!props.clearingAssets) props.onCloseClearAssets();
        }}
        onConfirm={props.onConfirmClearAssets}
        testId="clear-all-assets-dialog"
      />

      <ConfirmDialog
        open={props.confirmReset}
        title="重置浏览器本地存储？"
        description={
          <>
            将永久删除当前浏览器里的全部{" "}
            <span className="font-medium text-cream">{props.metasCount}</span>{" "}
            张画布、
            <span className="font-medium text-cream">
              {props.assetCount}
            </span>{" "}
            个素材及提示词库，并重建 IndexedDB 数据库以释放剩余占用。
            <span className="mt-2 block text-sand-500">
              此操作不可恢复；API Key 与主题设置会保留。
            </span>
          </>
        }
        confirmLabel="确认重置"
        danger
        loading={props.resetting}
        onClose={() => {
          if (!props.resetting) props.onCloseReset();
        }}
        onConfirm={props.onConfirmReset}
        testId="reset-storage-dialog"
      />
    </>
  );
}
