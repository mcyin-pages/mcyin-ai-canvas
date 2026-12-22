import { useEffect, useRef, useState } from "react";

/**
 * Node title inline editing state: draft sync, focus/select on open, commit
 * on blur/Enter and cancel on Escape.
 */
export function useNodeTitleEditing({
  id,
  title,
  renameNode,
}: {
  id: string;
  title: string;
  renameNode: (id: string, title: string) => void;
}) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editingTitle) setTitleDraft(title);
  }, [title, editingTitle]);

  useEffect(() => {
    if (!editingTitle) return;
    titleInputRef.current?.focus();
    titleInputRef.current?.select();
  }, [editingTitle]);

  function beginEditing() {
    setEditingTitle(true);
  }

  function finishTitleEditing() {
    const next = titleDraft.trim();
    setEditingTitle(false);
    if (next && next !== title) renameNode(id, next);
    else setTitleDraft(title);
  }

  function cancelTitleEditing() {
    setTitleDraft(title);
    setEditingTitle(false);
  }

  return {
    editingTitle,
    titleDraft,
    setTitleDraft,
    titleInputRef,
    beginEditing,
    finishTitleEditing,
    cancelTitleEditing,
  };
}
