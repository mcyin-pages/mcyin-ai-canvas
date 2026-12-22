const SCAN_BATCH_SIZE = 120;

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      setTimeout(resolve, 0);
      return;
    }
    const idle = (
      window as Window & {
        requestIdleCallback?: (
          callback: () => void,
          options?: { timeout?: number },
        ) => number;
      }
    ).requestIdleCallback;
    if (typeof idle === "function") idle(() => resolve(), { timeout: 100 });
    else window.setTimeout(resolve, 0);
  });
}

function readCursorBatch<T>(
  db: IDBDatabase,
  storeName: string,
  afterKey: IDBValidKey | undefined,
  limit: number,
  onValue: (value: T) => void,
): Promise<{ lastKey: IDBValidKey | undefined; done: boolean }> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(storeName, "readonly");
    } catch (error) {
      reject(error);
      return;
    }
    let settled = false;
    let lastKey: IDBValidKey | undefined;
    let done = false;
    let processed = 0;
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    tx.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve({ lastKey, done });
    };
    tx.onabort = () => fail(tx.error ?? new Error("读取本地数据被中断"));
    tx.onerror = () => fail(tx.error ?? new Error("读取本地数据失败"));

    let range: IDBKeyRange | null = null;
    if (afterKey !== undefined) {
      try {
        range = IDBKeyRange.lowerBound(afterKey, true);
      } catch {
        range = null;
      }
    }
    const request = tx.objectStore(storeName).openCursor(range);
    request.onerror = () =>
      fail(request.error ?? new Error("读取本地数据失败"));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        done = true;
        return;
      }
      try {
        onValue(cursor.value as T);
      } catch (error) {
        try {
          tx.abort();
        } catch {
          // Ignore abort failures.
        }
        fail(error);
        return;
      }
      lastKey = cursor.key;
      processed += 1;
      if (processed >= limit) {
        done = false;
        return;
      }
      cursor.continue();
    };
  });
}

/**
 * Iterates an IndexedDB object store in bounded batches. Each batch uses its
 * own transaction and yields to the main thread afterwards so large libraries
 * or canvases do not freeze the UI during reads and storage scans.
 */
export async function iterateStoreBatched<T>(
  db: IDBDatabase,
  storeName: string,
  onValue: (value: T) => void,
): Promise<void> {
  let afterKey: IDBValidKey | undefined;
  for (;;) {
    const batch = await readCursorBatch<T>(
      db,
      storeName,
      afterKey,
      SCAN_BATCH_SIZE,
      onValue,
    );
    if (batch.done) return;
    if (batch.lastKey === undefined) return;
    afterKey = batch.lastKey;
    await yieldToMainThread();
  }
}

/**
 * Iterates one record per transaction so the caller can await asynchronous
 * work (such as worker fingerprinting) without keeping an IndexedDB cursor
 * transaction alive or retaining bulky records in memory. The next record is
 * prefetched while the current one is processed, so at most two records are
 * held in memory and IndexedDB read latency overlaps worker hashing.
 */
export async function iterateStoreSequential<T>(
  db: IDBDatabase,
  storeName: string,
  onValue: (value: T) => Promise<void> | void,
): Promise<void> {
  const readNext = async (afterKey: IDBValidKey | undefined) => {
    let value: T | undefined;
    let found = false;
    const batch = await readCursorBatch<T>(
      db,
      storeName,
      afterKey,
      1,
      (item) => {
        value = item;
        found = true;
      },
    );
    return { found, value, lastKey: batch.lastKey, done: batch.done };
  };

  let current = await readNext(undefined);
  while (current.found) {
    const prefetch =
      current.lastKey !== undefined && !current.done
        ? readNext(current.lastKey).then(
            (result) => ({ ok: true as const, result }),
            (error) => ({ ok: false as const, error }),
          )
        : null;
    await onValue(current.value as T);
    if (!prefetch) return;
    const next = await prefetch;
    if (!next.ok) throw next.error;
    current = next.result;
  }
}
