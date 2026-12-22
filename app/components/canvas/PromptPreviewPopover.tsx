import { useEffect, type Dispatch, type SetStateAction } from "react";
import {
  PromptTokenPreviewCard,
  type HoveredPromptToken,
} from "./PromptTokenPreviewCard";

/**
 * Floating token preview layer. Hides the preview when the page/window scrolls
 * or resizes so the card never drifts away from its token.
 */
export function PromptPreviewPopover({
  nodeId,
  token,
  setToken,
}: {
  nodeId: string;
  token: HoveredPromptToken | null;
  setToken: Dispatch<SetStateAction<HoveredPromptToken | null>>;
}) {
  useEffect(() => {
    if (!token) return;
    const hidePreview = () => setToken(null);
    window.addEventListener("scroll", hidePreview, true);
    window.addEventListener("resize", hidePreview);
    return () => {
      window.removeEventListener("scroll", hidePreview, true);
      window.removeEventListener("resize", hidePreview);
    };
  }, [token, setToken]);

  if (!token) return null;
  return <PromptTokenPreviewCard nodeId={nodeId} token={token} />;
}
