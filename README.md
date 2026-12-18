# 小殷AI画布 · mcyin-ai-canvas

<p align="center">
  <img src="./public/favicon.svg" alt="小殷AI画布 Logo" width="88" height="88" />
</p>

> 纯客户端渲染的 AI 无限画布：在同一个浏览器里把「灵感便签 → 文本 → 图片 → 视频」串成一条可编辑、可断线、可持久化的工作流，直接调用 Agnes AI 的文本、图片与视频生成接口。交互参考 LibTV 的深色无限画布，主题色与站点图标取自指定的琥珀黄 / 炭黑主题图。

- 纯 SPA：`react-router.config.ts` 中 `ssr: false`，**禁用服务端渲染**，构建产物只有静态文件。
- 技术栈：React 19 + React Router 8（框架模式、SPA）+ Tailwind CSS 4 + `@xyflow/react` 13（无限画布）+ Video.js 10 / `@videojs/react`（视频播放）+ TypeScript + Vite 8。
- 零后端：所有数据（项目、节点、画布）只保存在当前浏览器（IndexedDB，失败时降级 `localStorage`）；API Key 只保存在本机 `localStorage`，由浏览器直接请求 `https://api.agnes-ai.cn`。

---

## 界面截图

**首页**：主题化 Hero、迷你无限画布示意与流程入口。

![首页截图](./docs/screenshots/home.jpeg)

**示例工作流画布**：灵感便签 → 文本生成 → 图片生成 → 视频生成，节点通过连线串联。

![示例工作流画布](./docs/screenshots/live-sample-flow.jpeg)

---

## 快速开始

环境要求：Node.js ≥ 22（豆包工作云电脑开发环境为 Node 22）、npm；需要现代浏览器（推荐 Chrome / Edge）。

```bash
npm install
npm run dev        # 开发：默认 http://localhost:5173
npm run build      # 构建纯客户端 SPA 到 build/client
npm run preview    # 本地预览构建产物：http://127.0.0.1:4173
```

常用脚本：

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动 Vite 开发服务器（SPA 模式） |
| `npm run build` | `react-router build`，输出 `build/client` 静态资源 |
| `npm run preview` / `npm run start` | 用 `vite preview` 托管 `build/client`（端口 4173） |
| `npm run typecheck` | 生成类型并执行 `tsc` |

---

## 部署

本项目是纯静态 SPA（`react-router.config.ts` 中 `ssr: false`），**不需要 Node 渲染服务器、后端服务或任何环境变量**。只要能把静态文件托管起来即可：

```bash
npm run build   # 产物位于 build/client/
```

`build/client/` 内包含 `index.html` 与带哈希的 `assets/` 等静态资源。由于使用前端路由（`/projects`、`/canvas/:projectId`、`/settings`），**所有托管方式都需要把未匹配的路径回退到 `index.html`**（SPA fallback）。

### 1. 本地 / 内网预览

```bash
npm run preview            # vite preview，默认 http://127.0.0.1:4173
npx serve build/client     # 或任意静态服务器
```

### 2. Nginx（自建服务器 / 云主机）

把 `build/client` 内的文件上传到站点目录（例如 `/var/www/mcyin-ai-canvas`）：

```nginx
server {
    listen 80;
    server_name example.com;
    root /var/www/mcyin-ai-canvas;
    index index.html;

    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

建议配合 HTTPS（如 Certbot / 云厂商证书），保证剪贴板、媒体下载等浏览器能力完整可用。

### 3. Vercel

1. 导入 Git 仓库（或使用 `vercel` CLI）。
2. Framework Preset 选择 Vite（或 Other），Build Command 填 `npm run build`，Output Directory 填 `build/client`。
3. 添加 `vercel.json` 配置 SPA 回退：

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

### 4. Netlify

在仓库根目录添加 `netlify.toml`：

```toml
[build]
  command = "npm run build"
  publish = "build/client"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

也可以直接在 Netlify 控制台的 Build settings 中填写构建命令与发布目录，并在 Redirects/Rewrites 中添加同样的回退规则。

### 5. Cloudflare Pages

- 构建命令：`npm run build`；输出目录：`build/client`；Node.js 版本 ≥ 20。
- 只要输出目录中**没有**顶层 `404.html`，Cloudflare Pages 会自动按 SPA 处理，将所有未匹配请求回退到 `/`（即 `index.html`），无需额外配置。

### 6. Cloudflare Workers（静态资源托管）

使用 Cloudflare Workers 的静态资源（Assets）能力托管 `build/client`，无需 Worker 脚本代码。在仓库根目录执行：

```bash
printf '/*\n Cache-Control: public, max-age=31536000, immutable\n' > ./public/_headers && echo '{"name":"ai-canvas","compatibility_date":"'$(date +%Y-%m-%d)'","assets":{"directory":"./build/client","not_found_handling":"single-page-application"}}' > wrangler.jsonc && npm run build
```

上述命令会：

1. 生成 `public/_headers`，为静态资源设置长缓存响应头（`npm run build` 时会被复制到 `build/client/_headers` 一并生效）；
2. 生成 `wrangler.jsonc`，声明 Worker 名称 `ai-canvas`、兼容日期，并把 `assets.directory` 指向 `./build/client`、`not_found_handling` 设为 `single-page-application`（未匹配路径自动回退到 `index.html`）；
3. 构建纯静态 SPA 产物到 `build/client`。

构建完成后部署：

```bash
npx wrangler deploy
```

> 说明：Windows 的 cmd / PowerShell 不支持上述 `printf` 与 `date +%Y-%m-%d` 语法，需在 Git Bash / WSL 等类 Unix 环境中执行，或手动创建 `_headers` 与 `wrangler.jsonc` 两个文件后再执行 `npm run build`。

### 7. 对象存储 + CDN（阿里云 OSS / 腾讯云 COS / AWS S3 等）

1. 将 `build/client` 内的全部文件上传到 Bucket。
2. 开启静态网站托管：默认首页设为 `index.html`。
3. 配置回退 / 路由规则：未命中文件的请求（403/404）返回 `index.html`（状态码 200），避免刷新 `/projects`、`/canvas/xxx` 出现 404。
4. 为 `assets/` 前缀设置长缓存（文件名自带哈希，可 `immutable`）；`index.html` 设为不缓存或短缓存，保证发版后及时更新。

### 8. GitHub Pages

- 仅适用于**根路径**托管：`https://<用户名>.github.io/`（用户/组织站点）或绑定了自定义域名的 Pages。
- 项目子路径（`https://<用户名>.github.io/<仓库名>/`）需要先修改 React Router 的 `basename` 与 Vite 的 `base`，当前仓库未做子路径适配，直接部署子路径会导致静态资源 404。
- 由于是 SPA 路由，需提供 `404.html` 回退（可复制 `index.html` 为 `404.html`），否则刷新 `/canvas/xxx` 等地址会 404。

**部署注意事项**

- 构建产物不包含 API Key；Key 只保存在访问者浏览器的 `localStorage` 中，由浏览器直接请求 Agnes AI。
- 所有项目数据保存在访问者浏览器的 IndexedDB 中，不同设备、不同域名之间不共享；换域名等于换一份本地数据。
- 建议使用 HTTPS 部署，并把站点放在域名根路径下（见上文子路径说明）。

---

## 配置 API Key

1. 打开 Agnes AI 官方快速开始文档：<https://www.agnes-ai.cn/zh-Hans/docs/quickstart>，按文档登录控制台创建并复制 API Key（以 `sk-` 开头）。
2. 启动应用后，在以下任意入口输入 Key 并保存：
   - 首次访问首页时自动出现的「连接 Agnes AI」弹窗（可先跳过，本会话内不再弹出）；
   - 首页「使用我的 API Key / 设置 API Key」按钮；
   - 画布顶栏右侧「设置 API Key / API 已连接」；
   - `/settings` 设置页。
3. 点击「测试并保存」会先调用一次 `POST /v1/chat/completions`（`agnes-3.0-flash`、`max_tokens: 1`）验证 Key。返回 429 时视为 Key 有效但当前限速，仍允许保存并提示；也可以选择「仅保存，不测试」。

**安全说明**

- 项目源码和构建产物中**不包含任何真实 API Key**。
- Key 仅保存在浏览器 `localStorage`（键名 `mcyin:apiKey`），不会写入项目数据、导出 JSON 或上传到任何自有服务器。画布导出文件不包含 Key。
- 请求由浏览器直接发往 `https://api.agnes-ai.cn`。请勿在公共电脑上保存 Key；使用后可在「设置」页清除。
- 如果 Key 曾出现在截图、聊天记录或公开仓库中，请到控制台吊销并重新生成。

---

## 功能一览

### 无限画布（`/canvas/:projectId`）

- **四类节点 + 分组**：灵感便签（note）、文本生成（`agnes-3.0-flash`）、图片生成（`agnes-image-2.5-flash`）、视频生成（`agnes-video-2.5-flash`），以及用于收纳多个节点的分组容器。
- **节点下方配置面板**：点击节点后在本体下方弹出配置面板（提示词、参数、生成 / 重试、下载 / 复制等），节点本体只展示内容；面板右上角提供「请求体」预览，可查看即将发送给 Agnes 接口的完整 JSON（超长 Data URI 与长文本自动省略显示，不包含 API Key）；双击节点标题可改名；悬停或单选时上方显示快捷工具条（信息、下载、查看大图、重试、副本、聚焦、删除等）。
- **选择与框选**：默认移动模式，在空白处拖拽平移画布；按住 `Space` / `Ctrl` 临时切换选择与移动（或点击底部工具栏切换），选择模式下拖动空白框选多个节点，`Shift` 拖拽也可框选；`Shift` / `Ctrl` 点击追加选择，`Ctrl/Cmd+A` 全选；多选时显示选区工具条（打组、解组、复制、删除）。
- **分组**：`Ctrl/Cmd+G` 打组、`Ctrl/Cmd+Shift+G` 解组；拖动组整体移动，拖入组自动归属，组作为连线起点时聚合组内成员内容。
- **菜单与快速创建**：双击空白弹出节点创建菜单；右键空白 / 节点 / 连线打开对应菜单；从输出端口拖到空白处弹出「引用该节点生成」并自动连线。
- **历史与剪贴板**：`Ctrl/Cmd+Z` 撤销、`Ctrl/Cmd+Shift+Z` / `Ctrl/Cmd+Y` 重做（50 步，运行态不入历史）；`Ctrl/Cmd+C/V` 复制粘贴节点（保留内部连线与分组），无内部剪贴板时读取系统剪贴板的文本 / 图片创建便签或图片节点；创建副本会带上指向原节点的上游连线。
- **连线与断开**：从节点右侧 `out` 端口拖到下游 `in` 端口建立有向连线（端口扩大点击热区并带吸附半径），从下游节点左侧 `in` 端口拖到空白处可反向创建并连接上游节点；悬停或选中连线会出现「断开」按钮，双击连线可直接断开，选中连线后拖动两端圆点可改接到其他节点，也可按 `Delete / Backspace` 或右键断开；非法连线会给出具体原因提示。可作上游：便签、文本、图片、分组（分组聚合组内成员）；可作下游：文本、图片、视频。自动拒绝自连、重复连接、循环连线、视频节点作为上游、便签 / 分组接收上游、组连接自己的组内成员等非法连接；视频节点连接的公网参考图片超过 5 张时也会按 Agnes Video 2.5 Flash 文档限制拦截。
- **上游上下文**：便签正文、文本结果、图片结果沿入边顺序汇聚为下游节点的参考上下文（文本拼接、图片作为参考图）；下游节点配置面板会预览上游内容，并可上下调整顺序（影响文本拼接顺序、参考图顺序与首尾帧取图顺序）。提示词输入框支持输入 `@` 引用上游节点：便签 / 文本内容会内联注入到提示词对应位置，图片会作为参考图（视频仅接受公网地址），分组会聚合组内成员；被引用的节点不再重复进入自动上游上下文。
- **拖入文件**：拖入图片文件直接创建图片节点（拖到图片节点上则替换底图），拖入 `.txt / .md` 创建便签。
- **画布辅助**：选择 / 移动工具、整理画布（按连线自动分列排布并适应视图，支持撤销）、缩放滑杆、适应视图、小地图开关、左侧可折叠创作面板（节点库 / 我的资产 / 提示词模板 / 节点搜索）、画布外观（深色 / 浅色主题、点 / 线 / 空白网格、显示图片信息）、帮助与快捷键弹窗、示例流程、导出 JSON、清空画布确认、自动保存（650ms 防抖 + 卸载/切换前保存）。
- **持久化**：项目存 IndexedDB（`mcyin-ai-canvas` / `projects`），上传素材存 `assets` 表，不可用时降级 `localStorage`；刷新页面后节点、连线、生成结果、画布设置与进行中的视频任务都会恢复。

### 文本节点

- 支持提示词、可选的「深度思考」开关（`chat_template_kwargs: { thinking: true }`）、多轮文本上下文拼接、上游图片理解（`image_url`，本地图自动转 Data URI）。
- 节点本体展示生成结果（只读，可选中复制，不支持直接修改）；配置面板提供提示词、生成 / 停止、复制结果、token 用量与耗时；保留多条历史结果，可切换主结果或删除。
- 生成中可取消；刷新页面时未完成的文本请求会标记为中断并提示重试。

### 图片节点

- 支持文生图、图生图、多图合成：连接上游图片、或上传本地底图（转为 Data URI），都会放进 `extra_body.image` 数组。
- 可选尺寸档位 `1K / 2K / 3K / 4K` 与比例（`1:1、3:4、4:3、16:9、9:16、2:3、3:2、21:9`），界面实时展示官方文档对应的输出像素。
- 请求严格按文档：参考图放 `extra_body.image`，`extra_body.response_format: "url"`；**不发送**顶层 `response_format` 与 `tags`。结果兼容 `data[0].url` 与 `b64_json`。
- 节点本体展示图片预览与多张结果缩略图（切换主图 / 删除 / 放大 / 下载）；可在画布外观里开启图片尺寸信息栏；配置面板提供提示词、尺寸比例、生成 / 停止、上传底图、下载、复制提示词。

### 视频节点

两种模式：

| 模式 | 说明 | 是否传 `aspect_ratio` |
| --- | --- | --- |
| 文生 / 参考 `text` | 自动判断：未提供参考图或参考音频时按「文生视频」提交；填写参考图片 / 参考音频，或连线中包含公网图片时，自动按「参考生成」提交（`<Picture N>` 参考图最多 5 张、参考音频最多 3 段，可仅有音频），可选比例与时长 | 传 |
| 首尾帧 `keyframe` | 指定首帧 / 尾帧图片，或自动取连线中的公开图片；至少提供一张 | **绝不传** |

**首尾帧模式的比例规则（重要）**

- 官方接口在 `keyframe` 模式下**禁止** `aspect_ratio`（真实接口会返回 HTTP 400：「keyframe 模式不能设置 aspect_ratio，输出宽高比跟随输入图片」）。因此本应用在首尾帧模式下：
  - UI **隐藏比例选择器**，改为展示说明「画幅跟随输入图片：首尾帧模式不传 `aspect_ratio`……」；
  - 构造请求体时完全省略 `aspect_ratio` 字段，只发送 `first_frame` / `last_frame`；
  - 输出画幅由输入图片决定（单帧时跟随首帧；首尾帧都提供时跟随首帧）。
- 单帧允许（只传 `first_frame` 或 `last_frame`）；本地 Data URI、`localhost`、`.local`、`.internal` 与内网地址不能作为视频输入，需要公网 `http(s)` 地址。
- 参考生成模式中，提示词里的 `<Picture N>` 对应 `images[N-1]`、`<Audio N>` 对应 `audios[N-1]`；界面提供参考图片/音频计数与本地图不可用提示。

**任务轮询**

- 创建任务后返回 `video_id`，每 1.5s 首次轮询、之后每 2s 轮询 `https://api.agnes-ai.cn/agnesapi?video_id=...&model_name=agnes-video-2.5-flash`。
- 429 与网络错误自动退避重试（最多 8 次），其他 4xx 立即失败；503 `video_queue_full`（免费用户视频队列已满）会展示可重试的错误并保留提示词，不会丢失设置；15 分钟超时。
- 进度、状态与 `videoId` 持久化，刷新页面后会继续轮询；完成后使用 Video.js 播放器展示，支持复制地址、下载与全屏预览，播放器宽高比随视频元数据更新。

### 首页、项目页、设置页

- **首页 `/`**：主题化 Hero、迷你无限画布示意、流程说明、最近画布、能力介绍、页脚。
- **项目页 `/projects`**：新建空白/示例画布、搜索、按更新时间/名称/节点数排序、复制、删除（带确认弹窗）、导出/导入 JSON（自动校验并清洗非法数据）、卡片展示节点数与更新时间。
- **设置页 `/settings`**：API Key 输入（显示/隐藏切换）、测试并保存、仅保存、清除 Key；显示画布数量、IndexedDB 状态、存储占用估算；可一键清空全部画布（需确认，且明确不清除 API Key）。
- **404**：未知路由与不存在的画布均有明确提示和返回入口。

---

## 主题与图标

主题色从用户指定的参考图量化提取，定义在 `app/app.css` 的 Tailwind v4 `@theme` 中：

| Token | 色值 | 用途 |
| --- | --- | --- |
| `--color-ink-950` | `#0c0a0b` | 页面最底色 / 图标底色（`theme_color`） |
| `--color-ink-900` | `#121011` | 侧栏 / 顶栏 |
| `--color-ink-800` | `#1d1919` | 节点卡片 |
| `--color-brand-300` | `#fad551` | 主强调（琥珀黄，来自参考图 `#fcd551`） |
| `--color-brand-500` | `#eea43b` | 渐变按钮中间色 |
| `--color-brand-600` / `--color-ember-400` | `#da8353` | 暖橙强调（来自参考图 `#da8353`） |
| `--color-peach-200` | `#fecda5` | 暖桃高亮（来自参考图 `#fecaa3`） |
| `--color-cream` | `#fff7ec` | 主文字 |
| `--color-sand-400` | `#a89484` | 次级文字 |

站点图标使用同一套黄橙渐变三角节点 Logo 与 `#0c0a0b` 深底：`public/favicon.svg`、`favicon.ico`（16/24/32/48/64）、`icon-192.png`、`icon-512.png`、`apple-touch-icon.png`、`icon-maskable-512.png` 与 `site.webmanifest`（`theme_color: #0c0a0b`）。

---

## 项目结构

```
mcyin-ai-canvas/
├─ app/
│  ├─ routes.ts / root.tsx        # 路由表与根布局（<html data-theme="dark">）
│  ├─ routes/                     # home / projects / canvas / settings / not-found
│  ├─ components/
│  │  ├─ canvas/                  # CanvasEditor、VideoPlayer、节点、边、工具条
│  │  │  ├─ nodes/                # NoteNode / TextNode / ImageNode / VideoNode / GroupNode / NodeShell
│  │  │  ├─ panels/               # 文本 / 图片 / 视频配置面板、节点信息、画布外观
│  │  │  ├─ menus/CanvasMenu.tsx  # 右键菜单与创建菜单
│  │  │  ├─ hooks/                # useCanvasGeneration（生成任务）
│  │  │  └─ NodeHoverToolbar / SelectionToolbar / SidePanel / CanvasActionsContext
│  │  ├─ ApiKeyModal.tsx、TopNav.tsx、ProjectCard.tsx、Logo.tsx、SiteFooter.tsx
│  │  └─ ui/                      # Button、Select、Modal、ConfirmDialog
│  ├─ context/                    # ApiKeyContext、ProjectsContext、ToastContext
│  ├─ lib/
│  │  ├─ agnes.ts                 # Agnes API 客户端（请求构造、错误、轮询）
│  │  ├─ graph.ts                 # 连线校验、上游上下文（含分组聚合）、节点复制
│  │  ├─ groups.ts / history.ts   # 分组几何与拖入吸附、撤销重做历史栈
│  │  ├─ clipboard.ts             # 节点复制粘贴与副本生成
│  │  ├─ shortcuts.ts             # 快捷键定义与匹配
│  │  ├─ projects.ts              # 项目/示例流程工厂、导入导出清洗、中断任务恢复
│  │  ├─ storage.ts               # IndexedDB（projects / assets）+ localStorage 降级
│  │  ├─ constants.ts             # 模型名、比例、输出尺寸表、提示词模板、默认值
│  │  ├─ types.ts / utils.ts
│  └─ app.css                     # Tailwind v4 主题（含浅色主题）、节点/连线/播放器样式
├─ public/                        # favicon / PNG 图标 / site.webmanifest
└─ react-router.config.ts (ssr: false)
```

### 数据模型速览

- 节点种类：`note | text | image | video | group`；节点间通过 `out → in` 的有向边连接；组内成员通过 `data.groupId` 关联。
- 文本节点字段：`prompt / thinking / result / texts / primaryTextId / status / error / usage / elapsedMs / title`。
- 图片节点字段：`prompt / size / ratio / imageUrl / uploadedUrl / images / primaryImageId / source / usedRefs / naturalWidth / naturalHeight / status ...`。
- 视频节点字段：`prompt / mode / ratio / seconds / firstFrame / lastFrame / refImageUrlInput / refAudioUrlsInput / videoId / status / progress / videoUrl / submittedMode / submittedSeconds / submittedAspectRatio ...`。
- 分组节点字段：`title`；项目设置字段：`settings.backgroundMode / showImageInfo / theme`。
- 复制节点会清空运行态（`status / error / result / videoId / progress / videoUrl` 等），避免把旧任务状态带到副本；历史快照同样不记录运行态字段。

---

## 常见问题

- **视频创建返回 429 / 503 `video_queue_full`**：这是 Agnes 免费额度/队列的限流行为，等待后重试即可；画布会保留提示词与设置。
- **参考生成使用本地图片报错**：视频接口只接受公网 `http(s)` 图片/音频；请先用图片节点生成（结果是公网 URL），或在参考图输入框粘贴公网地址。
- **首尾帧模式为什么没有比例选项**：接口不支持且会返回 400，输出比例跟随输入图片，详见上文。
- **刷新后视频还在生成**：视频任务状态已持久化，页面会按 `video_id` 自动继续轮询。
- **想换一台电脑继续画**：在项目页导出 JSON，再在新电脑导入；导出文件不包含 API Key，新环境需重新设置 Key。

---

## 参考文档

- 快速开始 / API Key：<https://www.agnes-ai.cn/zh-Hans/docs/quickstart>
- 文本生成 `agnes-3.0-flash`：<https://www.agnes-ai.cn/zh-Hans/docs/agnes-30-flash>
- 图片生成 `agnes-image-2.5-flash`：<https://www.agnes-ai.cn/zh-Hans/docs/agnes-image-25-flash>
- 视频生成 `agnes-video-2.5-flash`：<https://www.agnes-ai.cn/zh-Hans/docs/agnes-video-25-flash>

---

## 许可证

本项目采用 [MIT License](./LICENSE)，Copyright (c) 2026 mcyin。

- **允许**：自由使用、复制、修改、合并、发布、分发、再许可和/或销售本软件的副本。
- **条件**：在所有副本或软件的实质部分中保留版权声明与许可声明。
- **免责**：软件按「现状」提供，不附带任何明示或暗示的担保；作者或版权持有人不对任何索赔、损害或其他责任负责。

第三方依赖（React、React Router、Tailwind CSS、`@xyflow/react`、Video.js 等）遵循各自的开源许可证；使用 Agnes AI 相关接口时，请同时遵守 Agnes AI 的服务条款。