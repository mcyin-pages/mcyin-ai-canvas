import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  API_KEY_STORAGE_KEY,
  ONBOARDING_DISMISSED_KEY,
  SESSION_API_KEY_STORAGE_KEY,
} from "../lib/constants";
import { useToast } from "./ToastContext";

type KeyDialogState = {
  open: boolean;
  reason: string;
  autoOpened: boolean;
};

type ApiKeyContextValue = {
  apiKey: string;
  hasKey: boolean;
  saveApiKey: (key: string, options?: { sessionOnly?: boolean }) => boolean;
  clearApiKey: () => boolean;
  keyDialog: KeyDialogState;
  openKeyDialog: (reason?: string) => void;
  closeKeyDialog: () => void;
  ensureApiKey: (reason?: string) => boolean;
};

const ApiKeyContext = createContext<ApiKeyContextValue | null>(null);

function readStoredKey(): string {
  try {
    const sessionKey = sessionStorage
      .getItem(SESSION_API_KEY_STORAGE_KEY)
      ?.trim();
    if (sessionKey) return sessionKey;
  } catch {
    // Try the persistent key below.
  }
  try {
    return localStorage.getItem(API_KEY_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function ApiKeyProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [apiKey, setApiKey] = useState<string>(() => readStoredKey());
  const [keyDialog, setKeyDialog] = useState<KeyDialogState>({
    open: false,
    reason: "",
    autoOpened: false,
  });

  const openKeyDialog = useCallback((reason = "") => {
    setKeyDialog({ open: true, reason, autoOpened: false });
  }, []);

  // Prompt first-time visitors once per browser session, without blocking browsing.
  useEffect(() => {
    if (readStoredKey()) return;
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(ONBOARDING_DISMISSED_KEY) === "1";
    } catch {
      dismissed = false;
    }
    if (dismissed) return;
    const timer = window.setTimeout(() => {
      setKeyDialog((current) =>
        current.open ? current : { open: true, reason: "", autoOpened: true },
      );
    }, 650);
    return () => window.clearTimeout(timer);
  }, []);

  const saveApiKey = useCallback(
    (key: string, options: { sessionOnly?: boolean } = {}): boolean => {
      const trimmed = key.trim();
      setApiKey(trimmed);
      let persisted = true;
      if (!trimmed) {
        try {
          localStorage.removeItem(API_KEY_STORAGE_KEY);
        } catch {
          persisted = false;
        }
        try {
          sessionStorage.removeItem(SESSION_API_KEY_STORAGE_KEY);
        } catch {
          persisted = false;
        }
        return persisted;
      }
      try {
        if (options.sessionOnly) {
          sessionStorage.setItem(SESSION_API_KEY_STORAGE_KEY, trimmed);
          // Session-only mode must not silently fall back to an older persistent key.
          localStorage.removeItem(API_KEY_STORAGE_KEY);
        } else {
          localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
          sessionStorage.removeItem(SESSION_API_KEY_STORAGE_KEY);
        }
        sessionStorage.removeItem(ONBOARDING_DISMISSED_KEY);
      } catch {
        persisted = false;
      }
      return persisted;
    },
    [],
  );

  const clearApiKey = useCallback(() => saveApiKey(""), [saveApiKey]);

  const closeKeyDialog = useCallback(() => {
    setKeyDialog((current) => {
      if (current.autoOpened) {
        try {
          sessionStorage.setItem(ONBOARDING_DISMISSED_KEY, "1");
        } catch {
          // Ignore sessionStorage restrictions.
        }
      }
      return { open: false, reason: "", autoOpened: false };
    });
  }, []);

  const ensureApiKey = useCallback(
    (reason = "生成内容前，请先设置你的 Agnes API Key。") => {
      if (readStoredKey() || apiKey.trim()) return true;
      setKeyDialog({ open: true, reason, autoOpened: false });
      toast("请先设置 API Key，再开始生成。", "info");
      return false;
    },
    [apiKey, toast],
  );

  const value = useMemo<ApiKeyContextValue>(
    () => ({
      apiKey,
      hasKey: Boolean(apiKey.trim()),
      saveApiKey,
      clearApiKey,
      keyDialog,
      openKeyDialog,
      closeKeyDialog,
      ensureApiKey,
    }),
    [
      apiKey,
      saveApiKey,
      clearApiKey,
      keyDialog,
      openKeyDialog,
      closeKeyDialog,
      ensureApiKey,
    ],
  );

  return (
    <ApiKeyContext.Provider value={value}>{children}</ApiKeyContext.Provider>
  );
}

export function useApiKey(): ApiKeyContextValue {
  const context = useContext(ApiKeyContext);
  if (!context) throw new Error("useApiKey must be used inside ApiKeyProvider");
  return context;
}
