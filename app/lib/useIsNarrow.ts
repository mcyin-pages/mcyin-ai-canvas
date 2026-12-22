import { useEffect, useState } from "react";

/** Tailwind's `sm` breakpoint starts at 640px, so `max-sm` is `<= 639px`. */
const NARROW_QUERY = "(max-width: 639px)";

/** Reactive equivalent of Tailwind's `max-sm:` variant, for JS-driven layout. */
export function useIsNarrow(): boolean {
  const [isNarrow, setIsNarrow] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia(NARROW_QUERY).matches
      : false,
  );

  useEffect(() => {
    const media = window.matchMedia(NARROW_QUERY);
    const handleChange = () => setIsNarrow(media.matches);
    handleChange();
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  return isNarrow;
}
