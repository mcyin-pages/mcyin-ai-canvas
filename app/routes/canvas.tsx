import { CanvasEditor } from "../components/canvas/CanvasEditor";
import type { Route } from "./+types/canvas";

export function meta({}: Route.MetaArgs) {
  return [{ title: "画布 · 小殷AI画布" }];
}

export default function CanvasRoute({ params }: Route.ComponentProps) {
  return <CanvasEditor projectId={params.projectId} />;
}
