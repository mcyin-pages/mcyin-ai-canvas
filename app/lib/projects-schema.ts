import type { CanvasEdge, CanvasNode, Project, ProjectSettings } from "./types";

/**
 * Current persisted project schema.
 *
 * Version history:
 * - 1: legacy records saved before schemaVersion existed (video mode "reference").
 * - 2: explicit schemaVersion + legacy "reference" video mode folded into "text".
 */
export const PROJECT_SCHEMA_VERSION = 2;

export class ProjectImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectImportError";
  }
}

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeLegacyVideoNode(node: unknown): unknown {
  if (!isRecord(node) || node.type !== "video" || !isRecord(node.data)) return node;
  const mode = node.data.mode;
  if (mode === "text" || mode === "keyframe") return node;
  return { ...node, data: { ...node.data, mode: "text" } };
}

/** Each migration takes a record at version N and returns a record at N + 1. */
const migrations: Record<number, (record: RawRecord) => RawRecord> = {
  1: (record) => ({
    ...record,
    nodes: Array.isArray(record.nodes) ? record.nodes.map(normalizeLegacyVideoNode) : record.nodes,
    schemaVersion: 2,
  }),
};

function recordSchemaVersion(record: RawRecord): number {
  const version = record.schemaVersion;
  if (typeof version === "number" && Number.isFinite(version) && version >= 1) {
    return Math.floor(version);
  }
  return 1;
}

/**
 * Applies known migrations in order until the record reaches the current
 * schema. Unknown/future versions are still defensively normalized rather than
 * discarded, so a newer export imported into an older build stays usable.
 */
export function migrateProjectRecord(raw: unknown): RawRecord | null {
  if (!isRecord(raw)) return null;
  let record: RawRecord = { ...raw };
  let version = Math.min(recordSchemaVersion(record), PROJECT_SCHEMA_VERSION);
  while (version < PROJECT_SCHEMA_VERSION) {
    const migrate = migrations[version];
    if (!migrate) break;
    record = migrate(record);
    version = Math.max(version + 1, recordSchemaVersion(record));
  }
  return { ...record, schemaVersion: PROJECT_SCHEMA_VERSION };
}

function normalizeSettings(raw: unknown): ProjectSettings | undefined {
  if (!isRecord(raw)) return undefined;
  const settings: ProjectSettings = {};
  if (raw.backgroundMode === "dots" || raw.backgroundMode === "lines" || raw.backgroundMode === "blank") {
    settings.backgroundMode = raw.backgroundMode;
  }
  if (typeof raw.showImageInfo === "boolean") settings.showImageInfo = raw.showImageInfo;
  if (raw.theme === "dark" || raw.theme === "light") settings.theme = raw.theme;
  return Object.keys(settings).length ? settings : undefined;
}

/** Defensive normalization for records loaded from browser storage. */
export function normalizeProject(raw: unknown): Project | null {
  const migrated = migrateProjectRecord(raw);
  if (!migrated) return null;
  const record = migrated as Partial<Project>;
  if (typeof record.id !== "string" || !record.id) return null;
  const nodes = Array.isArray(record.nodes)
    ? record.nodes
        .filter((node): node is CanvasNode => Boolean(node && typeof node.id === "string" && node.position))
        .map(normalizeLegacyVideoNode as (node: CanvasNode) => CanvasNode)
    : [];
  const edges = Array.isArray(record.edges)
    ? record.edges.filter(
        (edge): edge is CanvasEdge =>
          Boolean(edge && typeof edge.id === "string" && typeof edge.source === "string" && typeof edge.target === "string"),
      )
    : [];
  const now = Date.now();
  const template =
    record.template === "blank" || record.template === "sample" || record.template === "upload"
      ? record.template
      : undefined;
  return {
    id: record.id,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: typeof record.name === "string" && record.name.trim() ? record.name : "未命名画布",
    createdAt: typeof record.createdAt === "number" ? record.createdAt : now,
    updatedAt: typeof record.updatedAt === "number" ? record.updatedAt : now,
    nodes,
    edges,
    viewport: record.viewport,
    template,
    forkedFrom: record.forkedFrom,
    settings: normalizeSettings(record.settings),
  };
}

/**
 * Validates an exported project JSON payload before it is imported into local
 * storage. Throws ProjectImportError with a user-facing Chinese message.
 */
export function parseProjectImport(text: string): Project {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ProjectImportError("文件不是有效的 JSON，无法导入。");
  }
  if (!isRecord(parsed)) {
    throw new ProjectImportError("文件结构不符合小殷AI画布的导出格式（缺少 nodes / edges）。");
  }
  if (!Array.isArray(parsed.nodes) || (parsed.edges !== undefined && !Array.isArray(parsed.edges))) {
    throw new ProjectImportError("文件结构不符合小殷AI画布的导出格式（缺少 nodes / edges）。");
  }
  const hasInvalidNode = parsed.nodes.some((node) => {
    if (!isRecord(node) || typeof node.id !== "string" || !node.id) return true;
    if (!isRecord(node.position) || typeof node.position.x !== "number" || typeof node.position.y !== "number") {
      return true;
    }
    return !isRecord(node.data);
  });
  if (hasInvalidNode) {
    throw new ProjectImportError("画布文件包含无效的节点数据，无法导入。");
  }
  if (parsed.edges !== undefined) {
    const hasInvalidEdge = parsed.edges.some(
      (edge) =>
        !isRecord(edge) ||
        typeof edge.id !== "string" ||
        !edge.id ||
        typeof edge.source !== "string" ||
        typeof edge.target !== "string",
    );
    if (hasInvalidEdge) {
      throw new ProjectImportError("画布文件包含无效的连线数据，无法导入。");
    }
  }
  const normalized = normalizeProject(parsed);
  if (!normalized) {
    throw new ProjectImportError("画布文件缺少有效的项目编号（id），无法导入。");
  }
  return normalized;
}