import { useEffect, useMemo, useState } from "react";
import type { MentionCandidate } from "../../lib/mentions";
import {
  buildMentionCandidates,
  buildPromptSegments,
  buildRawTokenCandidateMap,
  filterMentionCandidates,
  findMentionTrigger,
  type PromptSegment,
} from "../../lib/prompt-model";
import { getUpstreamMentionIds } from "../../lib/graph";
import type { CanvasEdge, CanvasNode } from "../../lib/types";

/**
 * Prompt parsing and `@` mention popup state: upstream candidate resolution,
 * token segments, active trigger and keyboard-filtered candidate list.
 */
export function usePromptMention({
  nodeId,
  value,
  nodes,
  edges,
  allowMediaMentions,
  allowedKinds,
  extraCandidates,
}: {
  nodeId: string;
  value: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  allowMediaMentions: boolean;
  allowedKinds?: MentionCandidate["kind"][];
  extraCandidates?: MentionCandidate[];
}) {
  const upstreamMentionIds = useMemo(
    () => getUpstreamMentionIds(nodes, edges, nodeId),
    [nodes, edges, nodeId],
  );
  const candidates = useMemo<MentionCandidate[]>(
    () =>
      buildMentionCandidates({
        nodes,
        edges,
        nodeId,
        allowMediaMentions,
        allowedKinds,
        extraCandidates,
      }),
    [nodes, edges, nodeId, allowMediaMentions, allowedKinds, extraCandidates],
  );
  const rawTokenCandidates = useMemo(
    () => buildRawTokenCandidateMap(extraCandidates),
    [extraCandidates],
  );
  const segments = useMemo<PromptSegment[]>(
    () =>
      buildPromptSegments({
        value,
        nodes,
        allowMediaMentions,
        rawTokenCandidates,
        upstreamMentionIds,
      }),
    [value, nodes, allowMediaMentions, rawTokenCandidates, upstreamMentionIds],
  );
  const [trigger, setTrigger] = useState<{
    start: number;
    query: string;
  } | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const filtered = useMemo(
    () => (trigger ? filterMentionCandidates(candidates, trigger.query) : []),
    [candidates, trigger],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [trigger?.query, trigger?.start]);

  function syncTrigger(nextValue: string, caret: number | null) {
    setTrigger(findMentionTrigger(nextValue, caret));
  }

  function clearTrigger() {
    setTrigger(null);
  }

  return {
    trigger,
    activeIndex,
    setActiveIndex,
    candidates,
    filtered,
    segments,
    syncTrigger,
    clearTrigger,
  };
}
