import type { ReactNode } from "react";
import { Image as ImageIcon, StickyNote, Type, Video } from "lucide-react";
import { cx } from "../../../lib/utils";
import type { CreatableNodeKind } from "../CanvasActionsContext";

const NODE_LIBRARY: Array<{
  kind: CreatableNodeKind;
  title: string;
  description: string;
  icon: ReactNode;
  accent: string;
}> = [
  {
    kind: "text",
    title: "文本生成",
    description: "文案、脚本、分镜与改写",
    icon: <Type size={15} />,
    accent: "border-sky-300/25 bg-sky-300/10 text-sky-200",
  },
  {
    kind: "image",
    title: "图片生成",
    description: "文生图、图生图与多图合成",
    icon: <ImageIcon size={15} />,
    accent: "border-brand-300/25 bg-brand-300/10 text-brand-300",
  },
  {
    kind: "video",
    title: "视频生成",
    description: "文生视频、首尾帧与参考生成",
    icon: <Video size={15} />,
    accent: "border-ember-400/30 bg-ember-400/10 text-ember-400",
  },
  {
    kind: "note",
    title: "灵感便签",
    description: "记录灵感并传给下游节点",
    icon: <StickyNote size={15} />,
    accent: "border-brand-300/25 bg-brand-300/10 text-brand-300",
  },
];

export function SidePanelNodesTab({
  onAddNode,
}: {
  onAddNode: (kind: CreatableNodeKind) => void;
}) {
  return (
    <div className="space-y-1.5">
      {NODE_LIBRARY.map((item) => (
        <button
          key={item.kind}
          type="button"
          onClick={() => onAddNode(item.kind)}
          data-testid={`side-add-${item.kind}`}
          className="focus-ring flex w-full items-center gap-2.5 rounded-xl border border-ink-700/75 bg-ink-850/70 px-2.5 py-2.5 text-left transition hover:border-brand-300/35 hover:bg-ink-850"
        >
          <span
            className={cx(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
              item.accent,
            )}
          >
            {item.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-semibold text-sand-100">
              {item.title}
            </span>
            <span className="mt-0.5 block truncate text-[10.5px] text-sand-500">
              {item.description}
            </span>
          </span>
        </button>
      ))}
      <p className="px-1 pt-1.5 text-[10.5px] leading-relaxed text-sand-500">
        提示：选中多个节点后按 Ctrl/Cmd+G
        可打组；从节点右侧端口拖到空白处可快速创建并连接下游节点。
      </p>
    </div>
  );
}
