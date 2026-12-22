import { Copy, Download } from "lucide-react";
import type { CanvasAssetRecord } from "../../lib/types";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";

export function AssetPreviewModal({
  record,
  onClose,
  onDownload,
  onCopy,
}: {
  record: CanvasAssetRecord | null;
  onClose: () => void;
  onDownload: () => void;
  onCopy: () => void;
}) {
  return (
    <Modal
      open={Boolean(record)}
      onClose={onClose}
      title={record?.name ?? "素材预览"}
      subtitle="素材保存在当前浏览器，所有画布共享使用。"
      size="lg"
      testId="asset-preview-dialog"
      footer={
        record ? (
          <>
            <Button
              variant="ghost"
              leftIcon={<Copy size={14} />}
              onClick={onCopy}
            >
              复制图片
            </Button>
            <Button
              variant="primary"
              leftIcon={<Download size={14} />}
              onClick={onDownload}
            >
              下载图片
            </Button>
          </>
        ) : undefined
      }
    >
      {record && (
        <div className="flex max-h-[62vh] min-h-[200px] items-center justify-center overflow-hidden rounded-xl border border-ink-700/80 bg-[#090708]">
          <img
            src={record.dataUrl}
            alt={record.name}
            draggable={false}
            className="max-h-[62vh] w-auto max-w-full object-contain"
          />
        </div>
      )}
    </Modal>
  );
}
