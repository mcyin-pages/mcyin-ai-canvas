import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { Group } from "lucide-react";
import type { CanvasNode, GroupNodeData } from "../../../lib/types";
import { useCanvasGraph } from "../CanvasActionsContext";
import { groupMembers } from "../../../lib/groups";
import { NodeShell } from "./NodeShell";

function GroupNodeImpl({ id, data, selected }: NodeProps<CanvasNode>) {
  const group = data as GroupNodeData;
  const { nodes } = useCanvasGraph();
  const count = groupMembers(id, nodes).length;

  return (
    <NodeShell
      id={id}
      kind="group"
      title={group.title || "组"}
      subtitle={`分组 · ${count} 个节点`}
      icon={<Group size={15} />}
      accentClass="border-brand-300/25 bg-brand-300/10 text-brand-300"
      selected={selected}
      minWidth={220}
      minHeight={140}
      showTarget={false}
      showSource
      bodyClassName="pointer-events-none"
    >
      <div className="pointer-events-none h-full w-full" />
    </NodeShell>
  );
}

export const GroupNode = memo(GroupNodeImpl);
