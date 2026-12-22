import { useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from "@xyflow/react";
import { Unplug } from "lucide-react";
import type { CanvasEdge } from "../../../lib/types";
import { useCanvasCommands } from "../CanvasActionsContext";

export function DisconnectableEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  style,
}: EdgeProps<CanvasEdge>) {
  const { deleteEdge } = useCanvasCommands();
  const [hovered, setHovered] = useState(false);

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.32,
  });

  const selectedActive = Boolean(selected);

  return (
    <g
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      data-testid={`edge-${id}`}
    >
      <title>双击断开连线</title>
      <BaseEdge
        id={id}
        path={edgePath}
        interactionWidth={26}
        style={{
          stroke: selected ? "#FAD551" : hovered ? "#E4B45C" : "#7A6254",
          strokeWidth: selected ? 2.4 : 1.9,
          filter: selected
            ? "drop-shadow(0 0 5px rgba(250,213,81,0.42))"
            : undefined,
          ...style,
        }}
      />
      {/* Direction cue near the target port */}
      <circle
        cx={targetX}
        cy={targetY}
        r={3}
        fill={selectedActive || hovered ? "#FAD551" : "#9C7C63"}
      />

      <EdgeLabelRenderer>
        {(selectedActive || hovered) && (
          <div
            style={{
              position: "absolute",
              zIndex: 60,
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY - 26}px)`,
              pointerEvents: "all",
            }}
            className="nodrag nopan"
          >
            <button
              type="button"
              data-testid="disconnect-edge"
              aria-label="断开连线"
              title="断开连线"
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
              onClick={(event) => {
                event.stopPropagation();
                deleteEdge(id);
              }}
              className="focus-ring flex h-8 items-center gap-1.5 rounded-full border border-brand-300/45 bg-ink-850/95 px-2.5 text-[11px] font-medium text-brand-200 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8),0_0_0_3px_rgba(12,10,11,0.7)] backdrop-blur-md transition hover:border-red-300/55 hover:bg-red-500/15 hover:text-red-200"
            >
              <Unplug size={13} />
              <span>断开</span>
            </button>
          </div>
        )}
      </EdgeLabelRenderer>
    </g>
  );
}
