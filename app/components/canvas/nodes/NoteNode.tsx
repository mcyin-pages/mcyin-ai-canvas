import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { StickyNote } from "lucide-react";
import type { CanvasNode, NoteNodeData } from "../../../lib/types";
import { createPromptSaveSnapshot } from "../../../lib/prompt-compile";
import { useCanvasCommands } from "../CanvasActionsContext";
import { PromptFieldActions } from "../../prompts/PromptFieldActions";
import { NodeShell } from "./NodeShell";

function NoteNodeImpl({ id, data, selected }: NodeProps<CanvasNode>) {
  const note = data as NoteNodeData;
  const { updateNodeData } = useCanvasCommands();
  const noteTitle = note.title || "灵感便签";

  return (
    <NodeShell
      id={id}
      kind="note"
      title={noteTitle}
      subtitle="SCRIPT · NOTE"
      icon={<StickyNote size={15} />}
      accentClass="border-brand-300/25 bg-brand-300/10 text-brand-300"
      selected={selected}
      showTarget={false}
      minWidth={240}
      minHeight={160}
    >
      <div className="space-y-2">
        <textarea
          value={note.content}
          onChange={(event) =>
            updateNodeData(id, { content: event.target.value })
          }
          placeholder="写下灵感、脚本或提示词草稿…&#10;连接到文本 / 图片 / 视频节点后会作为上游内容。"
          aria-label="便签内容"
          data-testid={`note-content-${id}`}
          rows={7}
          className="node-textarea min-h-[140px] resize-y"
        />
        <PromptFieldActions
          nodeId={id}
          value={note.content}
          onChange={(content) => updateNodeData(id, { content })}
          getSaveSnapshot={() =>
            createPromptSaveSnapshot({
              nodeTitle: noteTitle,
              kind: "note",
              text: note.content,
            })
          }
          emptyMessage="当前便签没有可保存的正文。"
        />
        <div className="flex items-center justify-between text-[10px] text-sand-500">
          <span>双击标题可改名 · 连接后作为下游语境</span>
          <span className="font-mono">{note.content.length} 字</span>
        </div>
      </div>
    </NodeShell>
  );
}

export const NoteNode = memo(NoteNodeImpl);
