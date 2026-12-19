import { ASSETS_CHANGED_EVENT } from "./constants";

export { ASSETS_CHANGED_EVENT };

export function notifyAssetsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ASSETS_CHANGED_EVENT));
  }
}

export function subscribeAssetsChanged(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(ASSETS_CHANGED_EVENT, listener);
  return () => window.removeEventListener(ASSETS_CHANGED_EVENT, listener);
}