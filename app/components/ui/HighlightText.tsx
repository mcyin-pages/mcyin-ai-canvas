import type { ReactNode } from "react";

/** Highlights every case-insensitive occurrence of `query` inside `text`. */
export function HighlightText({
  text,
  query,
}: {
  text: string;
  query?: string;
}): ReactNode {
  const keyword = query?.trim() ?? "";
  if (!keyword || !text) return text;
  const lowerText = text.toLowerCase();
  const lowerKeyword = keyword.toLowerCase();
  const parts: ReactNode[] = [];
  let cursor = 0;
  let matchIndex = lowerText.indexOf(lowerKeyword, cursor);
  if (matchIndex === -1) return text;
  while (matchIndex !== -1) {
    if (matchIndex > cursor) {
      parts.push(text.slice(cursor, matchIndex));
    }
    const matchEnd = matchIndex + lowerKeyword.length;
    parts.push(
      <mark
        key={`${matchIndex}-${matchEnd}`}
        className="rounded-[2px] bg-brand-300/20 text-brand-100"
      >
        {text.slice(matchIndex, matchEnd)}
      </mark>,
    );
    cursor = matchEnd;
    matchIndex = lowerText.indexOf(lowerKeyword, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}
