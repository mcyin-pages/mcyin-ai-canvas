import { PROMPT_TEMPLATES } from "../constants";
import type { PromptLibraryItem } from "../types";
import { uid } from "../utils/format";
import {
  PROMPTS_CHANGED_EVENT,
  PROMPT_LIBRARY_KEY,
  readRawStorage,
} from "./constants";

export type PromptLibraryInput = {
  title: string;
  description?: string;
  prompt: string;
};

export const PROMPT_LIBRARY_LIMITS = {
  title: 60,
  description: 120,
  prompt: 8000,
} as const;

const MAX_TITLE_LENGTH = PROMPT_LIBRARY_LIMITS.title;
const MAX_DESCRIPTION_LENGTH = PROMPT_LIBRARY_LIMITS.description;
const MAX_PROMPT_LENGTH = PROMPT_LIBRARY_LIMITS.prompt;

let promptCache: PromptLibraryItem[] | null = null;

function createDefaultPrompts(): PromptLibraryItem[] {
  const now = Date.now();
  return PROMPT_TEMPLATES.map((template, index) => ({
    id: template.id,
    title: template.title,
    description: template.description,
    prompt: template.prompt,
    createdAt: now + index,
    updatedAt: now + index,
  }));
}

function normalizePrompt(raw: unknown): PromptLibraryItem | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Partial<PromptLibraryItem>;
  if (
    typeof record.id !== "string" ||
    !record.id ||
    typeof record.title !== "string" ||
    typeof record.prompt !== "string"
  ) {
    return null;
  }
  const now = Date.now();
  return {
    id: record.id,
    title: record.title,
    description:
      typeof record.description === "string" ? record.description : "",
    prompt: record.prompt,
    createdAt: typeof record.createdAt === "number" ? record.createdAt : now,
    updatedAt: typeof record.updatedAt === "number" ? record.updatedAt : now,
  };
}

function readStoredPrompts(): PromptLibraryItem[] | null {
  const raw = readRawStorage(PROMPT_LIBRARY_KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const normalized = parsed
      .map(normalizePrompt)
      .filter((item): item is PromptLibraryItem => Boolean(item));
    if (parsed.length > 0 && normalized.length === 0) return null;
    return normalized;
  } catch {
    return null;
  }
}

function loadPrompts(): PromptLibraryItem[] {
  if (promptCache) return promptCache;
  if (typeof window === "undefined") {
    promptCache = createDefaultPrompts();
    return promptCache;
  }
  const stored = readStoredPrompts();
  if (stored !== null) {
    promptCache = stored;
    return promptCache;
  }
  const seeded = createDefaultPrompts();
  promptCache = seeded;
  try {
    localStorage.setItem(PROMPT_LIBRARY_KEY, JSON.stringify(seeded));
  } catch {
    // Defaults still work in memory if localStorage is unavailable.
  }
  return promptCache;
}

function notifyPromptsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PROMPTS_CHANGED_EVENT));
  }
}

function savePrompts(next: PromptLibraryItem[]): void {
  try {
    localStorage.setItem(PROMPT_LIBRARY_KEY, JSON.stringify(next));
  } catch {
    throw new Error("浏览器存储空间不足，无法保存提示词。");
  }
  promptCache = next;
  notifyPromptsChanged();
}

function normalizePromptInput(
  input: PromptLibraryInput,
): Required<PromptLibraryInput> {
  const title = input.title.trim();
  if (!title) throw new Error("请输入提示词标题。");
  if (title.length > MAX_TITLE_LENGTH) {
    throw new Error(`提示词标题不能超过 ${MAX_TITLE_LENGTH} 个字符。`);
  }
  const description = (input.description ?? "").trim();
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    throw new Error(`提示词说明不能超过 ${MAX_DESCRIPTION_LENGTH} 个字符。`);
  }
  const prompt = input.prompt.trim();
  if (!prompt) throw new Error("请输入提示词内容。");
  if (prompt.length > MAX_PROMPT_LENGTH) {
    throw new Error(`提示词内容不能超过 ${MAX_PROMPT_LENGTH} 个字符。`);
  }
  return { title, description, prompt };
}

export function listPrompts(): PromptLibraryItem[] {
  return [...loadPrompts()];
}

/**
 * Stable snapshot for useSyncExternalStore. The returned array is replaced
 * (never mutated) whenever the library changes, so subscribers share one list.
 */
export function getPromptsSnapshot(): PromptLibraryItem[] {
  return loadPrompts();
}

export function getPromptLibraryStats(): { count: number; bytes: number } {
  const raw = readRawStorage(PROMPT_LIBRARY_KEY);
  if (raw !== null) {
    let count = 0;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) count = parsed.length;
    } catch {
      count = 0;
    }
    const bytes =
      typeof Blob !== "undefined" ? new Blob([raw]).size : raw.length;
    return { count, bytes };
  }
  const fallback = createDefaultPrompts();
  const json = JSON.stringify(fallback);
  return {
    count: fallback.length,
    bytes: typeof Blob !== "undefined" ? new Blob([json]).size : json.length,
  };
}

export function createPrompt(input: PromptLibraryInput): PromptLibraryItem {
  const normalized = normalizePromptInput(input);
  const current = loadPrompts();
  const now = Date.now();
  const item: PromptLibraryItem = {
    id: uid("prompt"),
    ...normalized,
    createdAt: now,
    updatedAt: now,
  };
  savePrompts([...current, item]);
  return item;
}

export function updatePrompt(
  id: string,
  input: PromptLibraryInput,
): PromptLibraryItem {
  const current = loadPrompts();
  const existing = current.find((item) => item.id === id);
  if (!existing) throw new Error("提示词不存在或已被删除。");
  const normalized = normalizePromptInput(input);
  const updated: PromptLibraryItem = {
    ...existing,
    ...normalized,
    updatedAt: Date.now(),
  };
  savePrompts(current.map((item) => (item.id === id ? updated : item)));
  return updated;
}

export function removePrompt(id: string): boolean {
  const current = loadPrompts();
  const next = current.filter((item) => item.id !== id);
  if (next.length === current.length) return false;
  savePrompts(next);
  return true;
}

export function movePrompt(id: string, direction: -1 | 1): boolean {
  const current = loadPrompts();
  const index = current.findIndex((item) => item.id === id);
  if (index < 0) return false;
  const target = index + direction;
  if (target < 0 || target >= current.length) return false;
  const next = [...current];
  [next[index], next[target]] = [next[target], next[index]];
  savePrompts(next);
  return true;
}

/** Restores built-in prompts and keeps custom ones; order becomes defaults first, then custom. */
export function restoreDefaultPrompts(): number {
  const current = loadPrompts();
  const defaultIds = new Set(PROMPT_TEMPLATES.map((template) => template.id));
  const existingById = new Map(current.map((item) => [item.id, item]));
  const now = Date.now();
  const defaults = PROMPT_TEMPLATES.map((template, index) => {
    const existing = existingById.get(template.id);
    return {
      id: template.id,
      title: template.title,
      description: template.description,
      prompt: template.prompt,
      createdAt: existing?.createdAt ?? now + index,
      updatedAt: now,
    };
  });
  const custom = current.filter((item) => !defaultIds.has(item.id));
  const next = [...defaults, ...custom];
  savePrompts(next);
  return defaults.length;
}

export function resetPromptLibrary(): void {
  promptCache = null;
  try {
    localStorage.removeItem(PROMPT_LIBRARY_KEY);
  } catch {
    throw new Error("提示词库清理失败，请检查浏览器存储权限。");
  }
  notifyPromptsChanged();
}

export function subscribePromptsChanged(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onChanged = () => listener();
  const onStorage = (event: StorageEvent) => {
    if (event.key === PROMPT_LIBRARY_KEY || event.key === null) {
      promptCache = null;
      listener();
    }
  };
  window.addEventListener(PROMPTS_CHANGED_EVENT, onChanged);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PROMPTS_CHANGED_EVENT, onChanged);
    window.removeEventListener("storage", onStorage);
  };
}
