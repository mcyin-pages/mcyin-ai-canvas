import type { DragEvent } from "react";
import {
  Image as ImageIcon,
  StickyNote,
  Type,
  Upload,
  Video,
} from "lucide-react";
import type { CreatableNodeKind } from "../CanvasActionsContext";
const TOOL_ITEMS: Array<{
  kind: CreatableNodeKind;
  label: string;
  icon: typeof Type;
  testId: string;
  draggable: boolean;
}> = [
  {
    kind: "text",
    label: "文本生成",
    icon: Type,
    testId: "tool-text",
    draggable: true,
  },
  {
    kind: "image",
    label: "图片生成",
    icon: ImageIcon,
    testId: "tool-image",
    draggable: true,
  },
  {
    kind: "video",
    label: "视频生成",
    icon: Video,
    testId: "tool-video",
    draggable: true,
  },
  {
    kind: "note",
    label: "灵感便签",
    icon: StickyNote,
    testId: "tool-note",
    draggable: true,
  },
];

export function CanvasToolPalette(props: {
  onAddNode: (kind: CreatableNodeKind) => void;
  onDragStart: (
    event: DragEvent<HTMLButtonElement>,
    kind: CreatableNodeKind,
  ) => void;
  onUpload: () => void;
}) {
  return (
    <aside
      className="absolute top-1/2 left-3 z-20 flex -translate-y-1/2 flex-col gap-1 rounded-2xl border border-ink-600/80 bg-ink-850/90 p-1.5 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl max-sm:left-2 max-sm:gap-0.5 max-sm:p-1"
      aria-label="节点工具栏"
    >
      {TOOL_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.kind}
            type="button"
            draggable={item.draggable}
            onDragStart={(event) => props.onDragStart(event, item.kind)}
            onClick={() => props.onAddNode(item.kind)}
            data-testid={item.testId}
            aria-label={`添加${item.label}节点`}
            className="group focus-ring relative flex h-10 w-10 items-center justify-center rounded-xl text-sand-300 transition hover:bg-ink-750 hover:text-brand-200 active:scale-95"
          >
            <Icon size={17} />
            <span className="pointer-events-none absolute left-[calc(100%+12px)] hidden rounded-lg border border-ink-600 bg-ink-800 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap text-sand-100 opacity-0 shadow-xl transition group-hover:opacity-100 sm:block">
              {item.label}
              <span className="ml-1.5 text-sand-500">点击或拖入</span>
            </span>
          </button>
        );
      })}
      <div className="my-0.5 h-px w-full bg-ink-700/80" />
      <button
        type="button"
        onClick={props.onUpload}
        data-testid="tool-upload"
        aria-label="上传图片素材"
        className="group focus-ring relative flex h-10 w-10 items-center justify-center rounded-xl text-sand-300 transition hover:bg-ink-750 hover:text-brand-200 active:scale-95"
      >
        <Upload size={17} />
        <span className="pointer-events-none absolute left-[calc(100%+12px)] hidden rounded-lg border border-ink-600 bg-ink-800 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap text-sand-100 opacity-0 shadow-xl transition group-hover:opacity-100 sm:block">
          上传图片素材
        </span>
      </button>
    </aside>
  );
}
