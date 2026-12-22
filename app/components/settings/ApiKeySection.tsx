import { useEffect, useRef, useState, type FormEvent } from "react";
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
import {
  AGNES_BASE_URL,
  AGNES_DOCS,
  API_KEY_STORAGE_KEY,
} from "../../lib/constants";

export function ApiKeySection() {
  const { apiKey, hasKey, saveApiKey, clearApiKey } = useApiKey();
  const { toast } = useToast();
  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [testing, setTesting] = useState(false);
  const [sessionOnly, setSessionOnly] = useState(false);
  const validationIdRef = useRef(0);
  const validationAbortRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      validationIdRef.current += 1;
      validationAbortRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    setDraftKey(apiKey);
  }, [apiKey]);

  const cleanedKey = draftKey.trim();
  const maskedKey =
    apiKey.length > 10
      ? `${apiKey.slice(0, 5)}••••••••${apiKey.slice(-4)}`
      : apiKey
        ? "••••••••"
        : "";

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

  function invalidateValidation() {
    validationIdRef.current += 1;
    validationAbortRef.current?.abort();
    validationAbortRef.current = null;
    setTesting(false);
  }

  async function handleTestAndSave(event: FormEvent) {
    event.preventDefault();
    if (testing) return;
    const key = validateDraft();
    if (!key) return;
    validationAbortRef.current?.abort();
    const controller = new AbortController();
    validationAbortRef.current = controller;
    const validationId = ++validationIdRef.current;
    setTesting(true);
    try {
      const result = await validateApiKey(key, { signal: controller.signal });
      if (validationId !== validationIdRef.current || controller.signal.aborted)
        return;
      const persisted = saveApiKey(key, { sessionOnly });
      if (result.warning) {
        toast(result.warning, "info");
      } else if (!persisted) {
        toast(
          "API Key 验证通过，但浏览器拒绝写入；Key 仅在当前页面内存中有效。",
          "info",
        );
      } else {
        toast(
          sessionOnly
            ? "API Key 验证通过，仅保存到当前标签页会话。"
            : "API Key 验证通过，已保存在当前浏览器。",
          "success",
        );
      }
    } catch (error) {
      if (validationId !== validationIdRef.current || controller.signal.aborted)
        return;
      setKeyError(getErrorMessage(error));
      toast(`验证失败：${getErrorMessage(error)}`, "error");
    } finally {
      if (validationId === validationIdRef.current) {
        setTesting(false);
        validationAbortRef.current = null;
      }
    }
  }

  function handleSaveWithoutTest() {
    if (testing) return;
    const key = validateDraft();
    if (!key) return;
    invalidateValidation();
    const persisted = saveApiKey(key, { sessionOnly });
    toast(
      persisted
        ? sessionOnly
          ? "API Key 仅保存到当前标签页会话。"
          : "API Key 已保存到当前浏览器。"
        : "浏览器拒绝写入，Key 仅在当前页面内存中有效。",
      persisted ? "success" : "info",
    );
  }

  function handleClearKey() {
    invalidateValidation();
    const cleared = clearApiKey();
    setDraftKey("");
    setKeyError("");
    toast(
      cleared
        ? "已清除本机保存的 API Key。"
        : "Key 已从当前页面移除，但浏览器存储清理失败，请检查浏览器设置。",
      cleared ? "success" : "error",
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-ink-700/85 bg-ink-850/90 shadow-[0_24px_60px_-40px_rgba(0,0,0,0.9)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700/70 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-300/25 bg-brand-300/10 text-brand-300">
            <KeyRound size={17} />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold text-cream">
              Agnes API Key
            </h2>
            <p className="mt-0.5 text-[11.5px] text-sand-500">
              用于调用文本、图片与视频生成模型
            </p>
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

      <form
        onSubmit={(event) => void handleTestAndSave(event)}
        className="px-5 py-5 sm:px-6"
      >
        <label
          htmlFor="settings-api-key"
          className="text-[12.5px] font-medium text-sand-200"
        >
          API Key
        </label>
        <div className="relative mt-2">
          <input
            id="settings-api-key"
            type={showKey ? "text" : "password"}
            value={draftKey}
            onChange={(event) => {
              if (testing) invalidateValidation();
              setDraftKey(event.target.value);
              if (keyError) setKeyError("");
            }}
            placeholder="sk-..."
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(keyError)}
            aria-describedby={keyError ? "settings-key-error" : undefined}
            data-testid="settings-key-input"
            className="focus-ring h-11 w-full rounded-xl border border-ink-600 bg-ink-900/90 pr-11 pl-3.5 font-mono text-[13px] text-cream transition outline-none placeholder:text-sand-600 focus:border-brand-300/60"
          />
          <button
            type="button"
            onClick={() => setShowKey((value) => !value)}
            aria-label={showKey ? "隐藏 API Key" : "显示 API Key"}
            title={showKey ? "隐藏" : "显示"}
            data-testid="settings-toggle-key-visibility"
            className="focus-ring absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-sand-400 transition hover:bg-ink-750 hover:text-cream"
          >
            {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        {keyError && (
          <p
            id="settings-key-error"
            role="alert"
            className="mt-2 text-[12px] text-red-300"
            data-testid="settings-key-error"
          >
            {keyError}
          </p>
        )}
        {hasKey && (
          <p className="mt-2 text-[11.5px] text-sand-500">
            当前生效：
            <span className="font-mono text-sand-300">{maskedKey}</span>
          </p>
        )}

        <label className="mt-4 flex items-center gap-2 text-[12px] text-sand-400">
          <input
            type="checkbox"
            checked={sessionOnly}
            disabled={testing}
            onChange={(event) => setSessionOnly(event.target.checked)}
            className="h-4 w-4 accent-brand-300"
          />
          仅保存到当前标签页会话（关闭标签页后移除，不写入 localStorage）
        </label>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Button
            type="submit"
            variant="primary"
            loading={testing}
            leftIcon={
              testing ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <ShieldCheck size={15} />
              )
            }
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
          {(hasKey || testing) && (
            <Button
              variant="danger"
              onClick={handleClearKey}
              data-testid="settings-clear-key"
            >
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
        <div className="flex items-start gap-2">
          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
          <p className="min-w-0 flex-1 break-words">
            默认仅保存在本机{" "}
            <code className="rounded bg-ink-800 px-1 font-mono text-[10.5px] text-sand-300">
              localStorage
            </code>
            （{API_KEY_STORAGE_KEY}）；会话模式改用 sessionStorage
          </p>
        </div>
        <div className="flex items-start gap-2">
          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
          <p className="min-w-0 flex-1 break-words">
            浏览器直接请求{" "}
            <code className="rounded bg-ink-800 px-1 font-mono text-[10.5px] text-sand-300">
              {AGNES_BASE_URL.replace("https://", "")}
            </code>
            ，不经过本站服务器
          </p>
        </div>
        <div className="flex items-start gap-2">
          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
          <p className="min-w-0 flex-1 break-words">
            不会写入画布导出
            JSON；纯前端存储无法抵御恶意扩展或脚本注入，公共设备请使用会话模式并及时清除
          </p>
        </div>
      </div>
    </section>
  );
}
