type FlowItem = { id: string; width: number; height: number; order: number };

export type TidyDirection = "horizontal" | "vertical";

/**
 * Layered layout: left-to-right columns on desktop, top-to-bottom rows on phones
 * (a portrait screen has no room for a wide horizontal pipeline).
 */
export function layoutFlow(
  items: FlowItem[],
  edges: Array<[string, string]>,
  hGap: number,
  vGap: number,
  direction: TidyDirection = "horizontal",
): Map<string, { x: number; y: number }> {
  const ids = new Set(items.map((item) => item.id));
  const byId = new Map(items.map((item) => [item.id, item]));
  const preds = new Map<string, Set<string>>();
  const succs = new Map<string, Set<string>>();
  for (const item of items) {
    preds.set(item.id, new Set());
    succs.set(item.id, new Set());
  }
  for (const [from, to] of edges) {
    if (!ids.has(from) || !ids.has(to) || from === to) continue;
    succs.get(from)!.add(to);
    preds.get(to)!.add(from);
  }

  const indegree = new Map(
    items.map((item) => [item.id, preds.get(item.id)!.size]),
  );
  const layer = new Map(items.map((item) => [item.id, 0]));
  const queue = items
    .filter((item) => indegree.get(item.id) === 0)
    .sort((a, b) => a.order - b.order)
    .map((item) => item.id);
  const processed = new Set<string>();

  while (queue.length) {
    const id = queue.shift()!;
    processed.add(id);
    for (const succ of succs.get(id) ?? []) {
      layer.set(succ, Math.max(layer.get(succ) ?? 0, (layer.get(id) ?? 0) + 1));
      const next = (indegree.get(succ) ?? 0) - 1;
      indegree.set(succ, next);
      if (next === 0) queue.push(succ);
    }
  }
  const remaining = items.filter((item) => !processed.has(item.id));
  if (remaining.length) {
    const maxLayer = Math.max(0, ...layer.values());
    for (const item of remaining) layer.set(item.id, maxLayer + 1);
  }

  const byLayer = new Map<number, string[]>();
  for (const item of items) {
    const index = layer.get(item.id) ?? 0;
    const list = byLayer.get(index) ?? [];
    list.push(item.id);
    byLayer.set(index, list);
  }
  const layerKeys = [...byLayer.keys()].sort((a, b) => a - b);
  const positions = new Map<string, { x: number; y: number }>();

  if (direction === "vertical") {
    const rows = layerKeys.map((key) => {
      const layerIds = [...byLayer.get(key)!].sort(
        (a, b) => byId.get(a)!.order - byId.get(b)!.order || a.localeCompare(b),
      );
      let cursorX = 0;
      const placed = layerIds.map((id) => {
        const item = byId.get(id)!;
        const entry = { id, offsetX: cursorX, offsetY: 0 };
        cursorX += item.width + hGap;
        return entry;
      });
      const width = Math.max(0, cursorX - hGap);
      const height = Math.max(0, ...layerIds.map((id) => byId.get(id)!.height));
      return { width, height, placed };
    });
    const maxWidth = Math.max(0, ...rows.map((row) => row.width));
    let cursorY = 0;
    for (const row of rows) {
      const startX = Math.round((maxWidth - row.width) / 2);
      for (const item of row.placed) {
        const itemHeight = byId.get(item.id)!.height;
        positions.set(item.id, {
          x: startX + item.offsetX,
          y: cursorY + Math.round((row.height - itemHeight) / 2),
        });
      }
      cursorY += row.height + vGap;
    }
    return positions;
  }

  const columns: Array<{
    width: number;
    height: number;
    placed: Array<{ id: string; offsetX: number; offsetY: number }>;
  }> = [];
  for (const key of layerKeys) {
    const layerIds = [...byLayer.get(key)!].sort(
      (a, b) => byId.get(a)!.order - byId.get(b)!.order || a.localeCompare(b),
    );
    const width = Math.max(...layerIds.map((id) => byId.get(id)!.width));
    let offsetY = 0;
    const placed = layerIds.map((id) => {
      const item = byId.get(id)!;
      const entry = {
        id,
        offsetX: Math.round((width - item.width) / 2),
        offsetY,
      };
      offsetY += item.height + vGap;
      return entry;
    });
    columns.push({ width, height: Math.max(0, offsetY - vGap), placed });
  }

  const maxHeight = Math.max(0, ...columns.map((column) => column.height));
  let cursorX = 0;
  for (const column of columns) {
    const startY = Math.round((maxHeight - column.height) / 2);
    for (const item of column.placed) {
      positions.set(item.id, {
        x: cursorX + item.offsetX,
        y: startY + item.offsetY,
      });
    }
    cursorX += column.width + hGap;
  }
  return positions;
}
