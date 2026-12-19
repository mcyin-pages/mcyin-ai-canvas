import { useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { Button } from "../ui/Button";
import { useApiKey } from "../../context/ApiKeyContext";
import { useToast } from "../../context/ToastContext";
import { getErrorMessage, validateApiKey } from "../../lib/agnes";
import { AGNES_BASE_URL, AGNES_DOCS, API_KEY_STORAGE_KEY } from "../../lib/constants";

export function ApiKeySection() {
  const { apiKey, hasKey, saveApiKey, clearApiKey } = useApiKey();
  const { toast } = useToast();
  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setDraftKey(apiKey);
  }, [apiKey]);

  const cleanedKey = draftKey.trim();
  const maskedKey =
    apiKey.length > 10 ? `${apiKey.slice(0, 5)}••••••••${apiKey.slice(-4)}` : apiKey ? "••••••••" : "";

  function validateDraft(): string | null {
    if (!cleanedKey) {
      setKeyError("请输入 Agnes API Key。");
      return null;
    }
    if (!cleanedKey.startsWith("sk-")) {
      setKeyError("API Key 通常以 sk- 开头，请检查是否复制完整。");
      return null;
    }
    if (cleanedKey.length < 20) {
      setKeyError("API Key 长度不足，请检查是否复制完整。");
      return null;
    }
    setKeyError("");
    return cleanedKey;
  }

  async function handleTestAndSave(event: FormEvent) {
    event.preventDefault();
    if (testing) return;
    const key = validateDraft();
    if (!key) return;
    setTesting(true);
    try {
      const result = await validateApiKey(key);
      saveApiKey(key);
      if (result.warning) {
        toast(result.warning, "info");
      } else {
        toast("API Key 验证通过，已保存在当前浏览器。", "success");
      }
    } catch (error) {
      setKeyError(getErrorMessage(error));
      toast(`验证失败：${getErrorMessage(error)}`, "error");
    } finally {
      setTesting(false);
    }
  }

  function handleSaveWithoutTest() {
    if (testing) return;
    const key = validateDraft();
    if (!key) return;
    saveApiKey(key);
    toast("API Key 已保存到当前浏览器。", "success");
  }

  function handleClearKey() {
    clearApiKey();
    setDraftKey("");
    setKeyError("");
    toast("已清除本机保存的 API Key。", "success");
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-ink-700/85 bg-ink-850/90 shadow-[0_24px_60px_-40px_rgba(0,0,0,0.9)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700/70 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-300/25 bg-brand-300/10 text-brand-300">
            <KeyRound size={17} />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold text-cream">Agnes API Key</h2>
            <p className="mt-0.5 text-[11.5px] text-sand-500">用于调用文本、图片与视频生成模型</p>
          </div>
        </div>
        {hasKey ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-2.5 py-1 text-[11px] font-medium text-emerald-300"
            data-testid="settings-key-status"
          >
            <CheckCircle2 size={12} />
            已保存
          </span>
        ) : (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-ink-600 bg-ink-900 px-2.5 py-1 text-[11px] text-sand-400"
            data-testid="settings-key-status"
          >
            尚未设置
          </span>
        )}
      </div>

      <form onSubmit={(event) => void handleTestAndSave(event)} className="px-5 py-5 sm:px-6">
        <label htmlFor="settings-api-key" className="text-[12.5px] font-medium text-sand-200">
          API Key
        </label>
        <div className="relative mt-2">
          <input
            id="settings-api-key"
            type={showKey ? "text" : "password"}
            value={draftKey}
            onChange={(event) => {
              setDraftKey(event.target.value);
              if (keyError) setKeyError("");
            }}
            placeholder="sk-..."
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(keyError)}
            aria-describedby={keyError ? "settings-key-error" : undefined}
            data-testid="settings-key-input"
            className="focus-ring h-11 w-full rounded-xl border border-ink-600 bg-ink-900/90 pl-3.5 pr-11 font-mono text-[13px] text-cream placeholder:text-sand-600 outline-none transition focus:border-brand-300/60"
          />
          <button
            type="button"
            onClick={() => setShowKey((value) => !value)}
            aria-label={showKey ? "隐藏 API Key" : "显示 API Key"}
            title={showKey ? "隐藏" : "显示"}
            data-testid="settings-toggle-key-visibility"
            className="focus-ring absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-sand-400 transition hover:bg-ink-750 hover:text-cream"
          >
            {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        {keyError && (
          <p id="settings-key-error" role="alert" className="mt-2 text-[12px] text-red-300" data-testid="settings-key-error">
            {keyError}
          </p>
        )}
        {hasKey && (
          <p className="mt-2 text-[11.5px] text-sand-500">
            当前生效：<span className="font-mono text-sand-300">{maskedKey}</span>
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Button
            type="submit"
            variant="primary"
            loading={testing}
            leftIcon={testing ? <LoaderCircle size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
            data-testid="settings-test-save-key"
          >
            {testing ? "正在验证…" : "测试并保存"}
          </Button>
          <Button
            variant="secondary"
            onClick={handleSaveWithoutTest}
            disabled={testing || !cleanedKey}
            data-testid="settings-save-key"
          >
            仅保存，不测试
          </Button>
          {hasKey && (
            <Button variant="danger" onClick={handleClearKey} disabled={testing} data-testid="settings-clear-key">
              清除 Key
            </Button>
          )}
          <a
            href={AGNES_DOCS.quickstart}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring ml-auto inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-[12px] font-medium text-brand-200 transition hover:text-brand-100"
          >
            如何获取 API Key <ExternalLink size={12} />
          </a>
        </div>
      </form>

      <div className="grid gap-2.5 border-t border-ink-700/65 bg-ink-900/45 px-5 py-4 text-[12px] leading-relaxed text-sand-400 sm:grid-cols-3 sm:px-6">
        <div className="flex gap-2">
          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
          仅保存在本机 <code className="rounded bg-ink-800 px-1 font-mono text-[10.5px] text-sand-300">localStorage</code>，键名 {API_KEY_STORAGE_KEY}
        </div>
        <div className="flex gap-2">
          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
          浏览器直接请求 <code className="rounded bg-ink-800 px-1 font-mono text-[10.5px] text-sand-300">{AGNES_BASE_URL.replace("https://", "")}</code>，不经过本站服务器
        </div>
        <div className="flex gap-2">
          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
          永远不会写入画布导出 JSON，也不会被任何页面脚本上传
        </div>
      </div>
    </section>
  );
}