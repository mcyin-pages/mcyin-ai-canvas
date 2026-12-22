import type { Project } from "../types";
import { normalizeProject } from "../projects";
import { FALLBACK_KEY } from "./constants";

export function readProjectFallback(): Project[] {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeProject)
      .filter((item): item is Project => Boolean(item));
  } catch {
    return [];
  }
}

function writeProjectFallback(projects: Project[]): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(projects));
  } catch {
    throw new Error("浏览器存储空间不足，请删除部分含大图的画布后重试。");
  }
}

export function upsertProjectFallback(project: Project): void {
  const fallback = readProjectFallback().filter(
    (item) => item.id !== project.id,
  );
  fallback.push(project);
  writeProjectFallback(fallback);
}

export function removeProjectFallback(id: string): void {
  const fallback = readProjectFallback();
  if (fallback.some((item) => item.id === id)) {
    writeProjectFallback(fallback.filter((item) => item.id !== id));
  }
}

export function clearProjectFallback(): void {
  try {
    localStorage.removeItem(FALLBACK_KEY);
  } catch {
    throw new Error("项目降级副本清理失败，请检查浏览器存储权限。");
  }
}
