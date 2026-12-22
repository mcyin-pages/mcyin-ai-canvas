import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Tracks a temporary "copied" success state and clears its timeout on unmount
 * or when reset. Callers keep their own toast copy and default durations.
 */
export function useCopyFeedback(defaultDuration = 1600) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const markCopied = useCallback(
    (duration = defaultDuration) => {
      clearTimer();
      setCopied(true);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setCopied(false);
      }, duration);
    },
    [clearTimer, defaultDuration],
  );

  const reset = useCallback(() => {
    clearTimer();
    setCopied(false);
  }, [clearTimer]);

  return {
    copied,
    markCopied,
    reset,
  };
}
