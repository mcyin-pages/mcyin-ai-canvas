import { useEffect, type Dispatch, type SetStateAction } from "react";
import { isEditableTarget } from "../../../lib/shortcuts";

type UseCanvasKeyboardOptions = {
  setSpaceHeld: Dispatch<SetStateAction<boolean>>;
  setCtrlHeld: Dispatch<SetStateAction<boolean>>;
  undo: () => void;
  redo: () => void;
  selectAll: () => void;
  groupSelection: () => void;
  ungroupSelection: (ids?: string[]) => void;
  copySelection: () => Promise<void>;
  pasteClipboard: () => Promise<void>;
  deleteSelection: () => void;
  clearSelection: () => void;
};

/**
 * Global canvas shortcuts: undo/redo, select-all, group/ungroup, copy/paste,
 * delete and Escape, plus transient Space/Ctrl pan-tool modifiers. Skips while
 * dialogs/menus are open or focus is inside an editable control.
 */
export function useCanvasKeyboard({
  setSpaceHeld,
  setCtrlHeld,
  undo,
  redo,
  selectAll,
  groupSelection,
  ungroupSelection,
  copySelection,
  pasteClipboard,
  deleteSelection,
  clearSelection,
}: UseCanvasKeyboardOptions) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        document.querySelector(
          "[aria-modal='true'], [data-canvas-shortcuts-ignore]",
        )
      )
        return;
      if (document.querySelector("[role='menu'], [role='listbox']")) return;
      const target = event.target instanceof Element ? event.target : null;
      if (event.key === "Control") {
        if (!isEditableTarget(event.target)) setCtrlHeld(true);
        return;
      }
      if (event.code === "Space") {
        if (
          target?.closest(
            "button, input, textarea, select, a, [contenteditable='true']",
          )
        )
          return;
        if (isEditableTarget(event.target)) return;
        event.preventDefault();
        setSpaceHeld(true);
        return;
      }
      if (isEditableTarget(event.target)) return;
      if (target?.closest("[role='menu']")) return;

      const key = event.key.toLowerCase();
      const mod = event.metaKey || event.ctrlKey;

      if (mod && !event.altKey && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && !event.altKey && key === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (mod && !event.altKey && key === "a") {
        event.preventDefault();
        selectAll();
        return;
      }
      if (mod && !event.altKey && key === "g") {
        event.preventDefault();
        if (event.shiftKey) ungroupSelection();
        else groupSelection();
        return;
      }
      if (mod && !event.altKey && key === "c") {
        if (window.getSelection()?.toString()) return;
        event.preventDefault();
        void copySelection();
        return;
      }
      if (mod && !event.altKey && key === "v") {
        event.preventDefault();
        void pasteClipboard();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        deleteSelection();
        return;
      }
      if (event.key === "Escape") {
        clearSelection();
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Control") setCtrlHeld(false);
      if (event.code === "Space") setSpaceHeld(false);
    };

    const handleBlur = () => {
      setSpaceHeld(false);
      setCtrlHeld(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, [
    clearSelection,
    copySelection,
    deleteSelection,
    groupSelection,
    pasteClipboard,
    redo,
    selectAll,
    setCtrlHeld,
    setSpaceHeld,
    undo,
    ungroupSelection,
  ]);
}
