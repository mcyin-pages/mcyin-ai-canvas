import { useEffect, useState, type FormEvent } from "react";
import type { CanvasAssetSummary } from "../../lib/types";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";

export function AssetRenameModal({
  asset,
  onClose,
  onSubmit,
}: {
  asset: CanvasAssetSummary | null;
  onClose: () => void;
  onSubmit: (name: string) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(asset?.name ?? "");
    setError("");
  }, [asset]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("请输入素材名称。");
      return;
    }
    if (trimmed.length > 80) {
      setError("素材名称不能超过 80 个字符。");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const ok = await onSubmit(trimmed);
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(asset)}
      onClose={saving ? () => undefined : onClose}
      title="重命名素材"
      subtitle="名称只用于在素材库中识别，不会修改画布中已添加的节点。"
      size="sm"
      testId="asset-rename-dialog"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button type="submit" form="asset-rename-form" loading={saving}>
            保存名称
          </Button>
        </>
      }
    >
      <form
        id="asset-rename-form"
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-2.5"
      >
        <label
          htmlFor="asset-rename-input"
          className="block text-xs font-medium text-sand-300"
        >
          素材名称
        </label>
        <input
          id="asset-rename-input"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (error) setError("");
          }}
          maxLength={80}
          autoFocus
          disabled={saving}
          placeholder="输入素材名称"
          className="focus-ring h-10 w-full rounded-xl border border-ink-600 bg-ink-900/90 px-3 text-[13px] text-cream transition outline-none placeholder:text-sand-600 focus:border-brand-300/60 disabled:opacity-60"
        />
        {error && <p className="text-xs text-red-300">{error}</p>}
      </form>
    </Modal>
  );
}
