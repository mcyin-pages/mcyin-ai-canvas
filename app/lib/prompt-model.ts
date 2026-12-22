/**
 * Pure prompt-token model: parsing, mention candidates, trigger detection,
 * insertion and preview validation. Contains no DOM access so it can be reused
 * and reasoned about independently from the renderer/measurement layer.
 */

export {
  KIND_SUBTITLES,
  normalizeRawToken,
  mentionKind,
  buildMentionCandidates,
  buildRawTokenCandidateMap,
  filterMentionCandidates,
  findMentionTrigger,
  insertMentionValue,
  type MentionTrigger,
} from "./prompt/mentions";

export { TOKEN_REGEX, buildPromptSegments } from "./prompt/tokenize";
export {
  buildMentionPreview,
  buildRawTokenPreview,
} from "./prompt/mention-preview";
export type { TokenPreview, PromptSegment } from "./prompt/types";
