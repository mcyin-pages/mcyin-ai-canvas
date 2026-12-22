import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useProjectsActions } from "../../context/ProjectsContext";
import { useToast } from "../../context/ToastContext";
import { getErrorMessage } from "../../lib/agnes";
import {
  assertImportFileSize,
  createImportedProjectAsync,
  MAX_IMPORT_FILE_BYTES,
} from "../../lib/project-import";
import { readUtf8TextFile } from "../../lib/utils/text-file";
import type { ProjectMeta } from "../../lib/types";

/**
 * Page-level project library actions: create/example/duplicate/delete/import,
 * their pending flags, and the delete confirmation target.
 */
export function useProjectLibraryActions() {
  const navigate = useNavigate();
  const {
    createProject,
    createSampleProject,
    duplicateProject,
    deleteProject,
    saveProject,
  } = useProjectsActions();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importControllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => importControllerRef.current?.abort(), []);

  const [creating, setCreating] = useState(false);
  const [sampling, setSampling] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importPhase, setImportPhase] = useState<
    "reading" | "parsing" | "saving" | null
  >(null);
  const [pendingDelete, setPendingDelete] = useState<ProjectMeta | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function handleCreateBlank() {
    if (creating) return;
    setCreating(true);
    try {
      const project = await createProject();
      navigate(`/canvas/${project.id}`);
    } catch (error) {
      toast(`创建画布失败：${getErrorMessage(error)}`, "error");
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateSample() {
    if (sampling) return;
    setSampling(true);
    try {
      const project = await createSampleProject();
      toast("已创建示例流程。", "success");
      navigate(`/canvas/${project.id}`);
    } catch (error) {
      toast(`创建示例流程失败：${getErrorMessage(error)}`, "error");
    } finally {
      setSampling(false);
    }
  }

  async function handleDuplicate(meta: ProjectMeta) {
    try {
      const copy = await duplicateProject(meta.id);
      if (copy) toast(`已复制为「${copy.name}」。`, "success");
      else toast("原画布不存在，无法复制。", "error");
    } catch (error) {
      toast(`复制失败：${getErrorMessage(error)}`, "error");
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteProject(pendingDelete.id);
      toast(`已删除「${pendingDelete.name}」。`, "success");
      setPendingDelete(null);
    } catch (error) {
      toast(`删除失败：${getErrorMessage(error)}`, "error");
    } finally {
      setDeleting(false);
    }
  }

  function requestDelete(meta: ProjectMeta) {
    setPendingDelete(meta);
  }

  function cancelDelete() {
    if (!deleting) setPendingDelete(null);
  }

  function cancelImport() {
    if (importPhase === "saving") return;
    importControllerRef.current?.abort();
    toast("已取消导入，未保存新项目。", "info");
  }

  async function handleImportFile(file: File) {
    if (importing) return;
    setImporting(true);
    setImportPhase("reading");
    const controller = new AbortController();
    importControllerRef.current = controller;
    try {
      assertImportFileSize(file.size);
      const text = await readUtf8TextFile(
        file,
        MAX_IMPORT_FILE_BYTES,
        "画布文件",
      );
      if (controller.signal.aborted) return;
      setImportPhase("parsing");
      const imported = await createImportedProjectAsync(
        text,
        Date.now(),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setImportPhase("saving");
      await saveProject(imported);
      toast(`已导入「${imported.name}」。`, "success");
      navigate(`/canvas/${imported.id}`);
    } catch (error) {
      if (!controller.signal.aborted)
        toast(`导入失败：${getErrorMessage(error)}`, "error");
    } finally {
      if (importControllerRef.current === controller)
        importControllerRef.current = null;
      setImporting(false);
      setImportPhase(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return {
    fileInputRef,
    creating,
    sampling,
    importing,
    importPhase,
    cancelImport,
    deleting,
    pendingDelete,
    requestDelete,
    cancelDelete,
    handleCreateBlank,
    handleCreateSample,
    handleDuplicate,
    handleConfirmDelete,
    handleImportFile,
  };
}
