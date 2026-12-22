import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("canvas/:projectId", "routes/canvas.tsx"),
  route("projects", "routes/projects.tsx"),
  route("assets", "routes/assets.tsx"),
  route("settings", "routes/settings.tsx"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
