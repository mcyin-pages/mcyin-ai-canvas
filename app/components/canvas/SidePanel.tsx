import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Image as ImageIcon,
  Images,
  LoaderCircle,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  Type,
  Upload,
  Video,
  X,
} from "lucide-react";
import type { CanvasAssetRecord, CanvasNode } from "../../lib/types";
import { PROMPT_TEMPLATES } from "../../lib/constants";
import { getNodeTitle } from "../../lib/graph";
import { listAssets, putAsset, removeAsset, subscribeAssetsChanged } from "../../lib/storage";
import { cx, fileStem, fileToOptimizedDataUrl, pickImageFile, uid } from "../../lib/utils";
import { getErrorMessage } from "../../lib/agnes";
import { useToast } from "../../context/ToastContext";
import type { CreatableNodeKind } from "./CanvasActionsContext";

type SidePanelProps = {
  nodes: CanvasNode[];
  onClose: () => void;
  onAddNode: (kind: CreatableNodeKind) => void;
  onAddImage: (dataUrl: string, name: string) => void;
  onFocusNode: (id: string) => void;
  onCreatePromptNode: (prompt: string) => void;
};

type TabId = "nodes" | "assets" | "prompts" | "search";

const TABS: Array<{ id: TabId; label: string; icon: ReactNode }> = [
  { id: "nodes", label: "节点", icon: <Sparkles size={13} /> },
  { id: "assets", label: "资产", icon: <Images size={13} /> },
  { id: "prompts", label: "提示词", icon: <Type size={13} /> },
  { id: "search", label: "搜索", icon: <Search size={13} /> },
];

const NODE_LIBRARY: Array<{
  kind: CreatableNodeKind;
  title: string;
  description: string;
  icon: ReactNode;
  accent: string;
}> = [
  {
    kind: "text",
    title: "文本生成",
    description: "文案、脚本、分镜与改写",
    icon: <Type size={15} />,
    accent: "border-sky-300/25 bg-sky-300/10 text-sky-200",
  },
  {
    kind: "image",
    title: "图片生成",
    description: "文生图、图生图与多图合成",
    icon: <ImageIcon size={15} />,
    accent: "border-brand-300/25 bg-brand-300/10 text-brand-300",
  },
  {
    kind: "video",
    title: "视频生成",
    description: "文生视频、首尾帧与参考生成",
    icon: <Video size={15} />,
    accent: "border-ember-400/30 bg-ember-400/10 text-ember-400",
  },
  {
    kind: "note",
    title: "灵感便签",
    description: "记录灵感并传给下游节点",
    icon: <StickyNote size={15} />,
    accent: "border-brand-300/25 bg-brand-300/10 text-brand-300",
  },
];

function nodeSnippet(node: CanvasNode): string {
  const data = node.data as Record<string, unknown>;
  const candidates = [data.prompt, data.content, data.result, data.title];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function SidePanel({
  nodes,
  onClose,
  onAddNode,
  onAddImage,
  onFocusNode,
  onCreatePromptNode,
}: SidePanelProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<TabId>("nodes");
  const [assets, setAssets] = useState<CanvasAssetRecord[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [query, setQuery] = useState("");

  const refreshAssets = useCallback(async (silent = false) => {
    if (!silent) setAssetsLoading(true);
    try {
      setAssets(await listAssets());
    } catch {
      if (!silent) setAssets([]);
    } finally {
      if (!silent) setAssetsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== "assets") return;
    void refreshAssets();
    // The left toolbar upload button (and node uploads) save assets from
    // CanvasEditor, so refresh the visible asset list whenever the store changes.
    return subscribeAssetsChanged(() => void refreshAssets(true));
  }, [tab, refreshAssets]);

  async function handleUploadAsset() {
    if (uploading) return;
    const file = await pickImageFile();
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await fileToOptimizedDataUrl(file);
      await putAsset({
        id: uid("asset"),
        name: fileStem(file.name),
        dataUrl,
        createdAt: Date.now(),
      });
      await refreshAssets();
      toast("素材已加入我的资产。", "success");
    } catch (error) {
      toast(getErrorMessage(error), "error");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteAsset(id: string) {
    try {
      await removeAsset(id);
      setAssets((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      toast(getErrorMessage(error), "error");
    }
  }

  const searchResults = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return [];
    return nodes
      .filter((node) => {
        const data = node.data as Record<string, unknown>;
        const title = getNodeTitle(node.type ?? "note", node.data);
        const haystack = [
          title,
          typeof data.prompt === "string" ? data.prompt : "",
          typeof data.content === "string" ? data.content : "",
          typeof data.result === "string" ? data.result : "",
        ]
          .join("\n")
          .toLowerCase();
        return haystack.includes(keyword);
      })
      .slice(0, 30);
  }, [nodes, query]);

  return (
    <aside
      className="flex h-full w-[272px] shrink-0 flex-col border-r border-ink-700/80 bg-ink-900/95 text-sand-200 max-sm:fixed max-sm:inset-y-0 max-sm:left-0 max-sm:z-[150] max-sm:w-[min(300px,84vw)] max-sm:shadow-[0_24px_70px_-18px_rgba(0,0,0,0.9)]"
      data-testid="canvas-side-panel"
    >
      <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-ink-700/70 px-3.5">
        <span className="font-display text-[13px] font-semibold text-cream">创作面板</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="收起侧边栏"
          title="收起侧边栏"
          className="focus-ring flex h-7 w-7 items-center justify-center rounded-lg text-sand-400 transition hover:bg-ink-750 hover:text-cream"
        >
          <X size={15} />
        </button>
      </div>

      <div className="flex shrink-0 gap-0.5 border-b border-ink-700/70 px-2 py-1.5">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            data-testid={`side-tab-${item.id}`}
            className={cx(
              "focus-ring inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-lg text-[11px] font-medium transition",
              tab === item.id
                ? "bg-brand-300/12 text-brand-200"
                : "text-sand-400 hover:bg-white/[0.04] hover:text-sand-100",
            )}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {tab === "nodes" && (
          <div className="space-y-1.5">
            {NODE_LIBRARY.map((item) => (
              <button
                key={item.kind}
                type="button"
                onClick={() => onAddNode(item.kind)}
                data-testid={`side-add-${item.kind}`}
                className="focus-ring flex w-full items-center gap-2.5 rounded-xl border border-ink-700/75 bg-ink-850/70 px-2.5 py-2.5 text-left transition hover:border-brand-300/35 hover:bg-ink-850"
              >
                <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border", item.accent)}>
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold text-sand-100">{item.title}</span>
                  <span className="mt-0.5 block truncate text-[10.5px] text-sand-500">{item.description}</span>
                </span>
              </button>
            ))}
            <p className="px-1 pt-1.5 text-[10.5px] leading-relaxed text-sand-500">
              提示：选中多个节点后按 Ctrl/Cmd+G 可打组；从节点右侧端口拖到空白处可快速创建并连接下游节点。
            </p>
          </div>
        )}

        {tab === "assets" && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void handleUploadAsset()}
              disabled={uploading}
              data-testid="asset-upload"
              className="focus-ring inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-ink-600 bg-ink-850/60 text-[11.5px] font-medium text-sand-200 transition hover:border-brand-300/45 hover:text-brand-200 disabled:opacity-60"
            >
              {uploading ? <LoaderCircle size={14} className="animate-spin" /> : <Upload size={14} />}
              上传图片素材
            </button>
            {assetsLoading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-[11px] text-sand-500">
                <LoaderCircle size={13} className="animate-spin" />
                正在读取资产…
              </div>
            ) : assets.length === 0 ? (
              <p className="rounded-xl border border-dashed border-ink-700/80 px-3 py-5 text-center text-[11px] leading-relaxed text-sand-500">
                还没有保存的素材。上传的图片会保存在当前浏览器，可随时拖入画布复用。
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {assets.map((asset) => (
                  <div
                    key={asset.id}
                    className="group/asset relative overflow-hidden rounded-xl border border-ink-700/80 bg-ink-850/70"
                  >
                    <button
                      type="button"
                      onClick={() => onAddImage(asset.dataUrl, asset.name)}
                      title={`添加「${asset.name}」到画布`}
                      data-testid={`asset-use-${asset.id}`}
                      className="focus-ring block w-full"
                    >
                      <div className="aspect-square w-full overflow-hidden bg-[#090708]">
                        <img src={asset.dataUrl} alt={asset.name} draggable={false} className="h-full w-full object-cover" />
                      </div>
                      <div className="truncate px-2 py-1.5 text-left text-[10px] text-sand-400">{asset.name}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAsset(asset.id)}
                      aria-label={`删除素材 ${asset.name}`}
                      title="删除素材"
                      className="focus-ring absolute right-1 top-1 hidden h-6 w-6 items-center justify-center rounded-lg border border-white/10 bg-ink-950/80 text-sand-300 backdrop-blur transition hover:text-red-300 group-hover/asset:flex"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "prompts" && (
          <div className="space-y-1.5">
            {PROMPT_TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => onCreatePromptNode(template.prompt)}
                data-testid={`prompt-template-${template.id}`}
                className="focus-ring block w-full rounded-xl border border-ink-700/75 bg-ink-850/70 px-2.5 py-2.5 text-left transition hover:border-brand-300/35 hover:bg-ink-850"
              >
                <span className="block text-[12px] font-semibold text-sand-100">{template.title}</span>
                <span className="mt-0.5 block text-[10.5px] text-sand-500">{template.description}</span>
              </button>
            ))}
          </div>
        )}

        {tab === "search" && (
          <div className="space-y-2">
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sand-500" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索节点标题、提示词、内容…"
                aria-label="搜索画布节点"
                data-testid="side-search-input"
                className="node-input pl-8"
              />
            </div>
            {!query.trim() ? (
              <p className="px-1 py-2 text-[11px] leading-relaxed text-sand-500">
                输入关键词搜索画布里的节点，点击结果可选中并定位。
              </p>
            ) : searchResults.length === 0 ? (
              <p className="px-1 py-2 text-[11px] text-sand-500">没有匹配的节点。</p>
            ) : (
              <div className="space-y-1">
                {searchResults.map((node) => {
                  const snippet = nodeSnippet(node);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => onFocusNode(node.id)}
                      className="focus-ring block w-full rounded-xl border border-ink-700/75 bg-ink-850/70 px-2.5 py-2 text-left transition hover:border-brand-300/35"
                    >
                      <span className="block truncate text-[11.5px] font-semibold text-sand-100">
                        {getNodeTitle(node.type ?? "note", node.data)}
                      </span>
                      {snippet && (
                        <span className="mt-0.5 block truncate text-[10px] text-sand-500">{snippet}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
