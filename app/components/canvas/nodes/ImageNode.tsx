import { memo, useState, type SyntheticEvent } from "react";
import type { NodeProps } from "@xyflow/react";
import { Image as ImageIcon, ImagePlus, LoaderCircle, X } from "lucide-react";
import type { CanvasNode, ImageNodeData, ImageResultSlot } from "../../../lib/types";
import { MODELS } from "../../../lib/constants";
import { cx } from "../../../lib/utils";
import { useCanvasCommands, useCanvasSettings } from "../CanvasActionsContext";
import { ImageConfigPanel } from "../panels/ImageConfigPanel";
import { NodeError, NodeShell } from "./NodeShell";

function normalizeSlots(id: string, data: ImageNodeData): ImageResultSlot[] {
  if (data.images?.length) return data.images;
  if (!data.imageUrl) return [];
  return [{ id: `${id}-primary`, url: data.imageUrl, createdAt: 0 }];
}

function ImageNodeImpl({ id, data, selected }: NodeProps<CanvasNode>) {
  const image = data as ImageNodeData;
  const { updateNodeData, runImageNode, uploadIntoImageNode } = useCanvasCommands();
  const settings = useCanvasSettings();
  const running = image.status === "running";
  const aspectRatio = image.ratio.replace(":", " / ");
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(
    image.naturalWidth && image.naturalHeight
      ? { w: image.naturalWidth, h: image.naturalHeight }
      : null,
  );

  const slots = normalizeSlots(id, image);
  const primaryId =
    image.primaryImageId && slots.some((slot) => slot.id === image.primaryImageId)
      ? image.primaryImageId
      : slots[0]?.id;
  const primarySlot = slots.find((slot) => slot.id === primaryId);
  const primaryUrl = image.imageUrl ?? primarySlot?.url;

  function handleImageLoad(event: SyntheticEvent<HTMLImageElement>) {
    const target = event.currentTarget;
    if (target.naturalWidth > 0 && target.naturalHeight > 0) {
      const next = { w: target.naturalWidth, h: target.naturalHeight };
      setNatural(next);
      if (next.w !== image.naturalWidth || next.h !== image.naturalHeight) {
        updateNodeData(id, { naturalWidth: next.w, naturalHeight: next.h });
      }
    }
  }

  function selectSlot(slotId: string) {
    const slot = slots.find((item) => item.id === slotId);
    if (!slot) return;
    updateNodeData(id, (current) => {
      const node = current as ImageNodeData;
      return {
        ...node,
        images: normalizeSlots(id, node),
        primaryImageId: slot.id,
        imageUrl: slot.url,
        source: slot.url === node.uploadedUrl ? "upload" : "generated",
        status: "success",
        error: undefined,
      };
    });
  }

  function deleteSlot(slotId: string) {
    const target = slots.find((slot) => slot.id === slotId);
    if (!target) return;
    const remaining = slots.filter((slot) => slot.id !== slotId);
    updateNodeData(id, (current) => {
      const node = current as ImageNodeData;
      if (!remaining.length) {
        return {
          ...node,
          images: [],
          primaryImageId: undefined,
          imageUrl: undefined,
          uploadedUrl: node.uploadedUrl === target.url ? undefined : node.uploadedUrl,
          source: undefined,
          status: "idle",
          error: undefined,
        };
      }
      const nextPrimary =
        slotId === primaryId
          ? remaining[remaining.length - 1]
          : remaining.find((slot) => slot.id === primaryId) ?? remaining[remaining.length - 1];
      return {
        ...node,
        images: remaining,
        primaryImageId: nextPrimary.id,
        imageUrl: nextPrimary.url,
        uploadedUrl: node.uploadedUrl === target.url ? undefined : node.uploadedUrl,
        source: nextPrimary.url === node.uploadedUrl ? "upload" : "generated",
        status: "success",
      };
    });
  }

  return (
    <NodeShell
      id={id}
      kind="image"
      title={image.title || (image.source === "upload" ? "图片素材" : "图片生成")}
      subtitle={image.source === "upload" ? "LOCAL ASSET · DATA URI" : MODELS.image}
      icon={<ImageIcon size={15} />}
      accentClass="border-brand-300/25 bg-brand-300/10 text-brand-300"
      selected={selected}
      minWidth={280}
      minHeight={240}
      highlight={running}
      panel={<ImageConfigPanel id={id} data={image} />}
    >
      <div className="space-y-2">
        {primaryUrl ? (
          <div
            className="relative w-full overflow-hidden rounded-xl border border-ink-700/90 bg-[#090708]"
            style={{ aspectRatio }}
            data-testid={`image-preview-${id}`}
          >
            <img
              src={primaryUrl}
              alt={image.prompt || "画布图片"}
              draggable={false}
              onLoad={handleImageLoad}
              data-testid={`image-result-${id}`}
              className="h-full w-full select-none object-contain"
            />
            <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5">
              <span className="rounded-md border border-white/10 bg-ink-950/70 px-1.5 py-0.5 text-[9.5px] font-medium text-sand-200 backdrop-blur-md">
                {image.ratio} · {image.size}
              </span>
              {image.usedRefs ? (
                <span className="rounded-md border border-brand-300/20 bg-ink-950/70 px-1.5 py-0.5 text-[9.5px] font-medium text-brand-200 backdrop-blur-md">
                  {image.usedRefs > 1 ? `${image.usedRefs} 图合成` : "图生图"}
                </span>
              ) : image.source === "upload" ? (
                <span className="rounded-md border border-white/10 bg-ink-950/70 px-1.5 py-0.5 text-[9.5px] font-medium text-sand-200 backdrop-blur-md">
                  本地素材
                </span>
              ) : null}
            </div>
            {settings.showImageInfo && natural && (
              <div className="pointer-events-none absolute bottom-2 right-2">
                <span className="rounded-md bg-black/55 px-1.5 py-0.5 text-[9.5px] font-medium text-white backdrop-blur-sm">
                  {natural.w} × {natural.h}
                </span>
              </div>
            )}
            {slots.length > 1 && (
              <span className="pointer-events-none absolute left-2 top-2 rounded-full border border-white/10 bg-ink-950/75 px-2 py-0.5 text-[9.5px] font-medium text-sand-100 backdrop-blur-md">
                {slots.length} 张
              </span>
            )}
            {running && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink-950/68 text-xs font-medium text-brand-200 backdrop-blur-[2px]">
                <LoaderCircle size={24} className="animate-spin" />
                <span>正在绘制新画面…</span>
              </div>
            )}
          </div>
        ) : running ? (
          <div
            className="shimmer relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-brand-300/20"
            style={{ aspectRatio }}
          >
            <div className="flex flex-col items-center gap-2 text-xs font-medium text-brand-200">
              <LoaderCircle size={24} className="animate-spin" />
              <span>正在绘制画面…</span>
            </div>
          </div>
        ) : image.error ? (
          <div className="space-y-2">
            <NodeError message={image.error} />
            <button
              type="button"
              onClick={() => void runImageNode(id)}
              className="focus-ring h-8 w-full rounded-lg border border-ink-600 bg-ink-900/60 text-[11px] text-sand-300 transition hover:border-brand-300/40 hover:text-brand-200"
            >
              重试生成
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void uploadIntoImageNode(id)}
            data-testid={`image-empty-upload-${id}`}
            className="focus-ring group/empty flex min-h-[132px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink-600 bg-ink-900/45 px-4 py-6 text-center transition hover:border-brand-300/45 hover:bg-brand-300/[0.04]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-ink-600 bg-ink-850 text-sand-400 transition group-hover/empty:border-brand-300/35 group-hover/empty:text-brand-300">
              <ImagePlus size={18} />
            </span>
            <span className="text-[12px] font-medium text-sand-200">还没有画面，点击上传底图或直接生成</span>
            <span className="text-[10.5px] text-sand-500">支持 PNG / JPG / WebP，最大 15 MB · 无损压缩，保留原分辨率</span>
          </button>
        )}

        {slots.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5" data-testid={`image-batch-${id}`}>
            {slots.map((slot, index) => {
              const active = slot.id === primaryId;
              return (
                <div
                  key={slot.id}
                  className={cx(
                    "group/thumb relative h-10 w-10 overflow-hidden rounded-lg border transition",
                    active ? "border-brand-300/70" : "border-ink-600 hover:border-brand-300/45",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => selectSlot(slot.id)}
                    title={`设为主图（第 ${index + 1} 张）`}
                    data-testid={`image-slot-${id}-${index}`}
                    className="focus-ring block h-full w-full"
                  >
                    <img src={slot.url} alt={`结果 ${index + 1}`} draggable={false} className="h-full w-full object-cover" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSlot(slot.id)}
                    aria-label={`删除第 ${index + 1} 张结果`}
                    title="删除该结果"
                    className="focus-ring absolute right-0 top-0 hidden h-4 w-4 items-center justify-center rounded-bl-md bg-ink-950/85 text-sand-300 transition hover:text-red-300 group-hover/thumb:flex"
                  >
                    <X size={9} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </NodeShell>
  );
}

export const ImageNode = memo(ImageNodeImpl);
