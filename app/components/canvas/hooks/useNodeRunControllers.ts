import { useCallback, useRef } from "react";
import type { NodeRunSession } from "./node-runners/types";

export function useNodeRunControllers() {
  const abortMapRef = useRef(new Map<string, AbortController>());
  const runIdRef = useRef(0);

  const beginNodeRun = useCallback((id: string): NodeRunSession => {
    abortMapRef.current.get(id)?.abort();
    const controller = new AbortController();
    abortMapRef.current.set(id, controller);
    const runId = ++runIdRef.current;
    return {
      runId,
      signal: controller.signal,
      isCurrent: () => abortMapRef.current.get(id) === controller,
      finish: () => {
        if (abortMapRef.current.get(id) === controller)
          abortMapRef.current.delete(id);
      },
    };
  }, []);

  const cancelNodeRun = useCallback((id: string) => {
    abortMapRef.current.get(id)?.abort();
  }, []);

  const abortNode = useCallback((id: string) => {
    abortMapRef.current.get(id)?.abort();
    abortMapRef.current.delete(id);
  }, []);

  const abortAll = useCallback(() => {
    abortMapRef.current.forEach((controller) => controller.abort());
    abortMapRef.current.clear();
  }, []);

  return { beginNodeRun, cancelNodeRun, abortNode, abortAll };
}
