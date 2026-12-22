import {
  ASSETS_CHANGED_EVENT,
  ASSET_FALLBACK_KEY,
  FALLBACK_KEY,
  PROJECTS_CHANGED_EVENT,
} from "./constants";

export { ASSETS_CHANGED_EVENT, PROJECTS_CHANGED_EVENT };
export type StorageEventKind = "project" | "asset";
type ChangeSource = "local" | "external";
type DetailedListener = (kind: StorageEventKind, source: ChangeSource) => void;

const channelName = "mcyin:storage";
let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined")
    return null;
  if (!channel) channel = new BroadcastChannel(channelName);
  return channel;
}

function notify(kind: StorageEventKind): void {
  if (typeof window === "undefined") return;
  const eventName =
    kind === "project" ? PROJECTS_CHANGED_EVENT : ASSETS_CHANGED_EVENT;
  window.dispatchEvent(new Event(eventName));
  try {
    getChannel()?.postMessage(kind);
  } catch {
    // Same-tab delivery above still succeeds if a channel was externally closed.
  }
}

export function notifyProjectsChanged(): void {
  notify("project");
}

export function notifyAssetsChanged(): void {
  notify("asset");
}

export function subscribeProjectsChanged(listener: () => void): () => void {
  return subscribeStorageEvents((kind) => {
    if (kind === "project") listener();
  });
}

export function subscribeAssetsChanged(listener: () => void): () => void {
  return subscribeStorageEvents((kind) => {
    if (kind === "asset") listener();
  });
}

export function subscribeStorageEvents(listener: DetailedListener): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onProject = () => listener("project", "local");
  const onAsset = () => listener("asset", "local");
  const onChannel = (event: MessageEvent<StorageEventKind>) => {
    if (event.data === "project" || event.data === "asset")
      listener(event.data, "external");
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === FALLBACK_KEY) listener("project", "external");
    if (event.key === ASSET_FALLBACK_KEY) listener("asset", "external");
  };
  window.addEventListener(PROJECTS_CHANGED_EVENT, onProject);
  window.addEventListener(ASSETS_CHANGED_EVENT, onAsset);
  window.addEventListener("storage", onStorage);
  getChannel()?.addEventListener("message", onChannel);
  return () => {
    window.removeEventListener(PROJECTS_CHANGED_EVENT, onProject);
    window.removeEventListener(ASSETS_CHANGED_EVENT, onAsset);
    window.removeEventListener("storage", onStorage);
    channel?.removeEventListener("message", onChannel);
  };
}
