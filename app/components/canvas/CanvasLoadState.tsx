import { Link } from "react-router";
import { Plus } from "lucide-react";
import { LogoMark } from "../Logo";
import { Button } from "../ui/Button";

/** Full-page loading and missing/error states shown before the canvas is ready. */
export function CanvasLoadState({
  loadState,
  creatingBlank,
  onCreateBlank,
}: {
  loadState: "loading" | "missing" | "error";
  creatingBlank: boolean;
  onCreateBlank: () => void;
}) {
  if (loadState === "loading") {
    return (
      <div className="canvas-shell flex h-dvh w-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-center">
          <LogoMark size={54} className="animate-pulse" />
          <div className="text-sm text-sand-400">正在载入画布…</div>
        </div>
      </div>
    );
  }

  return (
    <div className="canvas-shell relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4">
      <div className="hero-grid pointer-events-none absolute inset-0" />
      <div className="relative w-full max-w-md rounded-2xl border border-ink-700 bg-ink-850/95 p-7 text-center shadow-2xl backdrop-blur-xl">
        <LogoMark size={50} className="mx-auto" />
        <h1 className="mt-4 font-display text-xl font-semibold text-cream">
          {loadState === "missing"
            ? "没有找到这张画布"
            : "载入画布时出了点问题"}
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-sand-400">
          {loadState === "missing"
            ? "它可能已被删除，或者链接里的画布编号不正确。"
            : "本地存储暂时不可用，请刷新页面重试，或先返回我的画布。"}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button
            variant="primary"
            leftIcon={<Plus size={15} />}
            loading={creatingBlank}
            onClick={onCreateBlank}
            data-testid="missing-create-blank"
          >
            新建空白画布
          </Button>
          <Link to="/projects">
            <Button variant="secondary">返回我的画布</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
