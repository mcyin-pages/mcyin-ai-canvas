import { useState } from "react";
import { useNavigate } from "react-router";
import { TopNav } from "../components/TopNav";
import { SiteFooter } from "../components/SiteFooter";
import { HeroSection } from "../components/home/HeroSection";
import { WorkflowStrip } from "../components/home/WorkflowStrip";
import { RecentProjectsSection } from "../components/home/RecentProjectsSection";
import { FeaturesSection } from "../components/home/FeaturesSection";
import { useApiKey } from "../context/ApiKeyContext";
import { useProjects } from "../context/ProjectsContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../lib/agnes";
import type { Route } from "./+types/home";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "小殷AI画布 · 节点式 AI 创作工作台" },
    {
      name: "description",
      content:
        "连接便签、文本、图片与视频，在无限画布中完成从创意构思到图像、视频生成的完整流程。",
    },
  ];
}

export default function HomePage() {
  const navigate = useNavigate();
  const { hasKey, openKeyDialog } = useApiKey();
  const { metas, ready, createProject, createSampleProject } = useProjects();
  const { toast } = useToast();
  const [starting, setStarting] = useState(false);
  const [sampling, setSampling] = useState(false);

  async function handleStart() {
    if (starting) return;
    setStarting(true);
    try {
      if (metas.length > 0) {
        navigate(`/canvas/${metas[0].id}`);
      } else {
        const project = await createProject();
        navigate(`/canvas/${project.id}`);
      }
    } catch (error) {
      toast(`无法打开画布：${getErrorMessage(error)}`, "error");
    } finally {
      setStarting(false);
    }
  }

  async function handleSample() {
    if (sampling) return;
    setSampling(true);
    try {
      const project = await createSampleProject();
      navigate(`/canvas/${project.id}`);
    } catch (error) {
      toast(`创建示例流程失败：${getErrorMessage(error)}`, "error");
    } finally {
      setSampling(false);
    }
  }

  const recent = metas.slice(0, 3);

  return (
    <div className="min-h-screen bg-ink-950">
      <TopNav />
      <main>
        <HeroSection
          hasKey={hasKey}
          onOpenKeyDialog={() => openKeyDialog()}
          starting={starting}
          onStart={() => void handleStart()}
          sampling={sampling}
          onSample={() => void handleSample()}
        />
        <WorkflowStrip />
        {ready && recent.length > 0 && (
          <RecentProjectsSection recent={recent} />
        )}
        <FeaturesSection hasRecent={recent.length > 0} />
      </main>
      <SiteFooter />
    </div>
  );
}
