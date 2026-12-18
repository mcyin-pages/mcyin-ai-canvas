import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, ExternalLink, KeyRound, ShieldCheck, Sparkles } from "lucide-react";
import { Modal } from "./ui/Modal";
import { Button } from "./ui/Button";
import { useApiKey } from "../context/ApiKeyContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage, validateApiKey } from "../lib/agnes";
import { AGNES_DOCS } from "../lib/constants";

export function ApiKeyModal() {
  const { apiKey, hasKey, saveApiKey, clearApiKey, keyDialog, closeKeyDialog } = useApiKey();
  const { toast } = useToast();
  const [input, setInput] = useState("");
  const [reveal, setReveal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (keyDialog.open) {
      setInput(apiKey);
      setReveal(false);
      setError("");
      setLoading(false);
    }
  }, [keyDialog.open, apiKey]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const key = input.trim();
    if (!key) {
      setError("请输入 API Key。");
      return;
    }
    if (!key.startsWith("sk-")) {
      setError("API Key 通常以 sk- 开头，请检查是否复制完整。");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await validateApiKey(key);
      saveApiKey(key);
      closeKeyDialog();
      if (result.warning) toast(result.warning, "info");
      else toast("API Key 验证成功，已保存在本机浏览器。", "success");
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setLoading(false);
    }
  }

  function handleRemove() {
    clearApiKey();
    setInput("");
    closeKeyDialog();
    toast("已移除本机保存的 API Key。", "info");
  }

  return (
    <Modal
      open={keyDialog.open}
      onClose={closeKeyDialog}
      testId="api-key-modal"
      size="md"
      title={
        <span className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-brand-300/30 bg-brand-300/10 text-brand-300">
            <KeyRound size={16} />
          </span>
          {hasKey ? "管理 Agnes API Key" : "连接 Agnes AI，开始创作"}
        </span>
      }
      subtitle={
        keyDialog.reason ||
        (keyDialog.autoOpened
          ? "输入你的 API Key，即可解锁文本、图片与视频生成。"
          : "使用你自己的 Agnes API Key，直连官方接口。")
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-brand-300/15 bg-gradient-to-br from-brand-300/[0.07] to-transparent p-3.5">
          <div className="flex gap-2.5 text-[12.5px] leading-relaxed text-sand-300">
            <Sparkles size={15} className="mt-0.5 shrink-0 text-brand-300" />
            <p>
              一套 Key 同时驱动 <span className="text-sand-100">Agnes 3.0 Flash</span>、
              <span className="text-sand-100"> Image 2.5 Flash</span> 与
              <span className="text-sand-100"> Video 2.5 Flash</span>。还没有 Key？前往{" "}
              <a
                href={AGNES_DOCS.quickstart}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-brand-300 underline decoration-brand-300/40 underline-offset-2 hover:text-brand-200"
              >
                Agnes 快速开始
                <ExternalLink size={11} />
              </a>{" "}
              查看获取方式。
            </p>
          </div>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-sand-300">API Key</span>
          <div className="relative">
            <input
              type={reveal ? "text" : "password"}
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                if (error) setError("");
              }}
              placeholder="sk-..."
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              data-testid="api-key-input"
              className="focus-ring h-11 w-full rounded-xl border border-ink-600 bg-ink-900/90 px-3.5 pr-11 font-mono text-sm text-cream placeholder:text-sand-500 focus:border-brand-300/60"
            />
            <button
              type="button"
              onClick={() => setReveal((value) => !value)}
              aria-label={reveal ? "隐藏 API Key" : "显示 API Key"}
              className="focus-ring absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-sand-400 transition hover:bg-white/[0.06] hover:text-sand-100"
            >
              {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        {error && (
          <div
            role="alert"
            data-testid="api-key-error"
            className="flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-500/[0.08] px-3 py-2.5 text-[12.5px] leading-relaxed text-red-200"
          >
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-start gap-2 text-[11.5px] leading-relaxed text-sand-500">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-sand-400" />
          <p>
            密钥只保存在当前浏览器的 localStorage，只会直连{" "}
            <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[10.5px] text-sand-300">api.agnes-ai.cn</code>
            ，不会写入画布文件或发送到其他服务器。公共设备使用后请及时移除。
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {hasKey ? (
            <button
              type="button"
              onClick={handleRemove}
              data-testid="api-key-remove"
              className="focus-ring rounded-lg px-2 py-1.5 text-xs text-red-300/85 transition hover:bg-red-500/10 hover:text-red-200"
            >
              移除已保存的 Key
            </button>
          ) : (
            <span />
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="md" onClick={closeKeyDialog} data-testid="api-key-skip">
              {hasKey ? "取消" : "先逛逛，稍后设置"}
            </Button>
            <Button type="submit" size="md" loading={loading} data-testid="api-key-submit" leftIcon={<KeyRound size={15} />}>
              {loading ? "验证中…" : hasKey ? "验证并更新" : "验证并进入"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}