export const FALLBACK_KEY = "mcyin:projects:fallback";
export const ASSET_FALLBACK_KEY = "mcyin:assets:fallback";
export const PROJECTS_CHANGED_EVENT = "mcyin:projects-changed";
export const ASSETS_CHANGED_EVENT = "mcyin:assets-changed";
export const PROMPT_LIBRARY_KEY = "mcyin:prompts:library";
export const PROMPTS_CHANGED_EVENT = "mcyin:prompts-changed";

export function readRawStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function removeStorageKey(key: string): boolean {
  try {
    if (localStorage.getItem(key) === null) return false;
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
