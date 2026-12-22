import { useCallback, useSyncExternalStore } from "react";
import {
  createPrompt as createPromptRecord,
  getPromptsSnapshot,
  movePrompt as movePromptRecord,
  removePrompt as removePromptRecord,
  restoreDefaultPrompts as restoreDefaultPromptRecords,
  subscribePromptsChanged,
  updatePrompt as updatePromptRecord,
  type PromptLibraryInput,
} from "../../lib/storage";
import { getErrorMessage } from "../../lib/agnes";
import { useToast } from "../../context/ToastContext";

/**
 * Global prompt library state and CRUD actions shared across canvases.
 * Uses an external store so the sidebar, assets page and import dialogs share
 * one snapshot instead of duplicating state and subscriptions.
 */
export function usePromptLibrary() {
  const { toast } = useToast();
  const prompts = useSyncExternalStore(
    subscribePromptsChanged,
    getPromptsSnapshot,
    getPromptsSnapshot,
  );

  const run = useCallback(
    (action: () => void, successMessage?: string): boolean => {
      try {
        action();
        if (successMessage) toast(successMessage, "success");
        return true;
      } catch (error) {
        toast(getErrorMessage(error), "error");
        return false;
      }
    },
    [toast],
  );

  const createPromptItem = useCallback(
    (input: PromptLibraryInput) =>
      run(() => {
        createPromptRecord(input);
      }, "已新建提示词。"),
    [run],
  );

  const updatePromptItem = useCallback(
    (id: string, input: PromptLibraryInput) =>
      run(() => {
        updatePromptRecord(id, input);
      }, "已保存提示词。"),
    [run],
  );

  const removePromptItem = useCallback(
    (id: string) =>
      run(() => {
        removePromptRecord(id);
      }, "已删除提示词。"),
    [run],
  );

  const movePromptItem = useCallback(
    (id: string, direction: -1 | 1) =>
      run(() => {
        movePromptRecord(id, direction);
      }),
    [run],
  );

  const restoreDefaultPromptItems = useCallback(
    () =>
      run(() => {
        restoreDefaultPromptRecords();
      }, "已恢复默认提示词，自定义提示词已保留。"),
    [run],
  );

  return {
    prompts,
    createPromptItem,
    updatePromptItem,
    removePromptItem,
    movePromptItem,
    restoreDefaultPromptItems,
  };
}

export type PromptLibraryController = ReturnType<typeof usePromptLibrary>;
