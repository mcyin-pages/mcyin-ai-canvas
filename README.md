# 小殷AI画布 · 节点式 AI 创作工作台

> [!WARNING]
> **本项目目前处于 Alpha 阶段**：功能、界面、接口与本地数据格式均**随时可能发生变化**（包括不兼容的破坏性调整），请勿直接用于生产环境，并注意自行备份画布数据。

<p align="center">
  <img src="./public/favicon.svg" alt="小殷AI画布 Logo" width="88" height="88" />
</p>

> 纯客户端渲染的 AI 无限画布：把「灵感便签 → 文本 → 图片 → 视频」串成一条可编辑、可断线、可持久化的工作流，直接调用 Agnes AI 的文本、图片与视频生成接口。深色无限画布搭配琥珀黄 / 炭黑主题，数据与 API Key 都只留在当前浏览器。

<p>
  <strong>纯静态 SPA</strong> · <strong>零后端</strong> · <strong>本地优先</strong> · <strong>移动端适配</strong>
</p>

- 纯 SPA：`react-router.config.ts` 中 `ssr: false`，**禁用服务端渲染**，构建产物只有静态文件。
- 技术栈：React 19 + React Router 8（框架模式、SPA）+ Tailwind CSS 4 + `@xyflow/react` 13（无限画布）+ Video.js 10 / `@videojs/react`（视频播放）+ TypeScript + Vite 8。
- 零后端：项目、节点、素材库、提示词库都保存在当前浏览器；API Key 可按用户选择仅保留在 `sessionStorage` 会话中或持久化到本机 `localStorage`，由浏览器直接请求 `https://api.agnes-ai.cn`。

## 目录

- [界面截图](#界面截图)
- [快速开始](#快速开始)
- [功能一览](#功能一览)
  - [无限画布](#无限画布)
  - [节点能力](#节点能力)
  - [共享素材库与提示词库](#共享素材库与提示词库)
  - [首页、项目页、设置页](#首页项目页设置页)
- [数据与隐私](#数据与隐私)
- [性能与实现](#性能与实现)
- [项目结构](#项目结构)
- [数据模型速览](#数据模型速览)
- [部署](#部署)
- [常见问题](#常见问题)
- [参考文档](#参考文档)
- [许可证](#许可证)

---

## 界面截图

**首页**：主题化 Hero、迷你无限画布示意与流程入口。

![首页截图](./docs/screenshots/home.png)

**示例工作流画布**：灵感便签 → 文本生成 → 图片生成 → 视频生成，节点通过连线串联。示例画布首次打开会自动整理布局；移动端按纵向排列并自动聚焦第一个节点。

![示例工作流画布](./docs/screenshots/live-sample-flow.png)

---

## 快速开始

环境要求：Node.js ≥ 22、npm；需要现代浏览器（推荐 Chrome / Edge）。

```bash
npm install
npm run dev        # 开发：默认 http://localhost:5173
npm run build      # 构建纯客户端 SPA 到 build/client
npm run preview    # 本地预览构建产物：http://127.0.0.1:4173
```

常用脚本：

| 命令                                | 说明                                               |
| ----------------------------------- | -------------------------------------------------- |
| `npm run dev`                       | 启动 Vite 开发服务器（SPA 模式）                   |
| `npm run build`                     | `react-router build`，输出 `build/client` 静态资源 |
| `npm run preview` / `npm run start` | 用 `vite preview` 托管 `build/client`（端口 4173） |
| `npm run typecheck`                 | 生成路由类型并执行 `tsc`                           |

项目默认不需要环境变量或后端服务；仅部署到子路径时需要设置可选的 `VITE_BASE_PATH`（见部署章节）。

---

## 功能一览

### 无限画布（`/canvas/:projectId`）

- **四类节点 + 分组**：灵感便签（note）、文本生成（`agnes-3.0-flash`）、图片生成（`agnes-image-2.5-flash`）、视频生成（`agnes-video-2.5-flash`），以及用于收纳多个节点的分组容器。
- **首次打开自动整理**：示例画布和新建空白画布首次打开时，会等待 React Flow 完成节点尺寸测量后按连线自动整理布局（桌面端横向分列，窄屏纵向堆叠）、适应视图；移动端还会额外聚焦第一个非分组节点。**导入 JSON 的画布不会触发自动整理**，会保留文件里的原始节点位置。
- **节点下方配置面板**：点击节点后在本体下方弹出配置面板（提示词、参数、生成 / 重试、下载 / 复制等），节点本体只展示内容；面板右上角提供「请求体」预览，可查看即将发送给 Agnes 接口的完整 JSON（超长 Data URI 与长文本自动省略显示，不包含 API Key）；双击节点标题可改名；悬停或单选时上方显示快捷工具条（信息、下载、查看大图、重试、副本、聚焦、删除等）。
- **移动端适配**：窄屏下侧栏以覆盖式抽屉呈现，节点配置面板改为全宽底部抽屉；拖动节点不会误触发配置面板；侧栏与工具栏、选择工具条均按窄屏布局适配。
- **选择与框选**：默认移动模式，在空白处拖拽平移画布；按住 `Space` / `Ctrl` 临时切换选择与移动（或点击底部工具栏切换），选择模式下拖动空白框选多个节点，`Shift` 拖拽也可框选；`Shift` / `Ctrl` 点击追加选择，`Ctrl/Cmd+A` 全选；多选时显示选区工具条（打组、解组、复制、删除）。
- **分组**：`Ctrl/Cmd+G` 打组、`Ctrl/Cmd+Shift+G` 解组；拖动组整体移动，拖入组自动归属，组作为连线起点时聚合组内成员内容。
- **菜单与快速创建**：双击空白弹出节点创建菜单；右键空白 / 节点 / 连线打开对应菜单；从输出端口拖到空白处弹出「引用该节点生成」并自动连线。
- **历史与剪贴板**：`Ctrl/Cmd+Z` 撤销、`Ctrl/Cmd+Shift+Z` / `Ctrl/Cmd+Y` 重做（50 步，运行态不入历史）；`Ctrl/Cmd+C/V` 复制粘贴节点（保留内部连线与分组），无内部剪贴板时读取系统剪贴板的文本 / 图片创建便签或图片节点；创建副本会带上指向原节点的上游连线。
- **连线与断开**：从节点右侧 `out` 端口拖到下游 `in` 端口建立有向连线（端口扩大点击热区并带吸附半径），从下游节点左侧 `in` 端口拖到空白处可反向创建并连接上游节点；悬停或选中连线会出现「断开」按钮，双击连线可直接断开，选中连线后拖动两端圆点可改接到其他节点，也可按 `Delete / Backspace` 或右键断开；非法连线会给出具体原因提示。可作上游：便签、文本、图片、分组（分组聚合组内成员）；可作下游：文本、图片、视频。自动拒绝自连、重复连接、循环连线、视频节点作为上游、便签 / 分组接收上游、组连接自己的组内成员等非法连接；视频节点连接的公网参考图片超过 5 张时也会按 Agnes Video 2.5 Flash 文档限制拦截。
- **上游上下文与 `@` 引用**：便签正文、文本结果、图片结果沿入边顺序汇聚为下游节点的参考上下文（文本拼接、图片作为参考图）；下游节点配置面板会预览上游内容，并可上下调整顺序（影响文本拼接顺序、参考图顺序与首尾帧取图顺序）。提示词输入框支持输入 `@` 引用上游节点：便签 / 文本内容会内联注入到提示词对应位置，图片会作为参考图（视频仅接受公网地址），分组会聚合组内成员；被引用的节点不再重复进入自动上游上下文。
- **拖入文件**：拖入图片文件直接创建图片节点（拖到图片节点上则追加到该节点的图片槽位），拖入 `.txt / .md` 创建便签；画布内上传的本地图片会同时保存一份到“我的资产”。
- **画布辅助**：选择 / 移动工具、整理画布（按连线自动分列排布并适应视图，支持撤销）、缩放滑杆、适应视图、小地图开关、左侧可折叠创作面板（节点库 / 资产 / 提示词 / 节点搜索）、画布外观（深色 / 浅色主题、点 / 线 / 空白网格、显示图片信息）、帮助与快捷键弹窗、示例流程、导出 JSON、清空画布确认、自动保存（650ms 防抖 + 卸载 / 切换前保存）。
- **持久化**：项目、媒体 Blob 与轻量摘要存 IndexedDB 正式命名空间 `mcyin-ai-canvas`，不可用时降级到 `mcyin:projects:fallback` / `mcyin:assets:fallback` 对应的 `localStorage` 键；当前版本写入的节点、连线、生成结果、画布设置与进行中的视频任务可恢复。旧测试命名空间与旧格式不做迁移或双读，遇到版本不匹配不会自动删库，只能显式重置。
- **生成媒体结果**：成功的生成图片/视频保留服务端返回的远程 URL，不再自动下载字节或写入本地备份；图片会尝试生成轻量缩略图，失败不影响原结果。完整导出会把本地上传的 Blob 媒体内嵌到 JSON，远程生成结果保留 URL 引用；已登记资产但字节缺失时会明确拒绝“完整备份”假成功。
- **示例媒体地址**：示例使用站点资源路径并由 `VITE_BASE_PATH` 补全部署前缀；画布先加载 `sample-thumb.jpg`，灯箱/下载才加载原始 4K PNG。提交给生成接口前会补全当前公网域名，非公网预览回退为 `https://ai-canvas.mcyin.com`。

### 节点能力

#### 便签与文本

- **便签**：直接在节点内编辑灵感、脚本或提示词草稿；连接后正文会作为下游文本 / 图片 / 视频的上游内容。
- **文本生成**：支持提示词、可选的「深度思考」开关（`chat_template_kwargs: { enable_thinking: true }`）、多轮文本上下文拼接、上游图片理解（`image_url`，本地图自动转 Data URI）。支持 SSE 流式增量显示，跨分片事件、`[DONE]`、usage 与普通 JSON 回退统一处理；每条历史结果保存模型、提示词、参考输入、参数和提交时间。
- 节点本体展示生成结果（只读，可选中复制，不支持直接修改）；配置面板提供提示词、生成 / 停止本地等待、复制结果、token 用量与耗时；保留多条历史结果，可切换主结果或删除。
- 取消只停止本地请求与渲染，不代表 Agnes 服务端已撤销；刷新页面时未完成的文本请求会标记为中断并提示重试。
- 提示词输入框支持从全局提示词库**导入提示词**（替换 / 追加）以及把编译后的最终文本**另存为提示词**。

#### 图片节点

- 支持文生图、图生图、多图合成：连接的上游图片会自动作为参考图参与；**图片节点自身的主图和上传底图默认不参与生成，必须在提示词中通过 `@` 引用对应的 `<Picture N>` 后才提交**。
- 支持上传本地图片：新上传会按槽位追加到图片节点，并自动保存到全局素材库；上传时生成缩略图并记录原图尺寸。
- 可选尺寸档位 `1K / 2K / 3K / 4K` 与比例（`1:1、3:4、4:3、16:9、9:16、2:3、3:2、21:9`），界面实时展示官方文档对应的输出像素。
- 请求严格按文档：参考图放 `extra_body.image`，`extra_body.response_format: "url"`；**不发送**顶层 `response_format` 与 `tags`。结果兼容 `data[0].url` 与 `b64_json`。
- 节点本体展示图片预览与多张结果缩略图（切换主图 / 删除 / 放大 / 下载）。普通缩放下主图使用缩略图，放大到 `1.3x` 以上时切换为原图；槽位条继续使用缩略图，灯箱 / 下载 / 导出始终使用原图。画布外观可开启图片尺寸信息栏；配置面板提供提示词、尺寸比例、生成 / 停止、上传底图、下载、复制提示词。

#### 视频节点

两种模式：

| 模式               | 说明                                                                                                                                                                                                          | 是否传 `aspect_ratio` |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 文生 / 参考 `text` | 自动判断：未提供参考图或参考音频时按「文生视频」提交；填写参考图片 / 参考音频，或连线中包含公网图片时，自动按「参考生成」提交（`<Picture N>` 参考图最多 5 张、参考音频最多 3 段，可仅有音频），可选比例与时长 | 传                    |
| 首尾帧 `keyframe`  | 指定首帧 / 尾帧图片，或自动取连线中的公开图片；至少提供一张                                                                                                                                                   | **绝不传**            |

**首尾帧模式的比例规则（重要）**

- 官方接口在 `keyframe` 模式下**禁止** `aspect_ratio`（真实接口会返回 HTTP 400：「keyframe 模式不能设置 aspect_ratio，输出宽高比跟随输入图片」）。因此本应用在首尾帧模式下：
  - UI **隐藏比例选择器**，改为展示说明「画幅跟随输入图片：首尾帧模式不传 `aspect_ratio`……」；
  - 构造请求体时完全省略 `aspect_ratio` 字段，只发送 `first_frame` / `last_frame`；
  - 输出画幅由输入图片决定（单帧时跟随首帧；首尾帧都提供时跟随首帧）。
- 单帧允许（只传 `first_frame` 或 `last_frame`）；本地 Data URI、`localhost`、`.local`、`.internal` 与内网地址不能作为视频输入，需要公网 `http(s)` 地址。
- 参考生成模式中，提示词里的 `<Picture N>` 对应 `images[N-1]`、`<Audio N>` 对应 `audios[N-1]`；界面提供参考图片 / 音频计数与本地图不可用提示。

**预览与任务轮询**

- 未播放前不会挂载视频播放器：缩略预览最多同时加载 2 个视频元数据，12 秒超时自动释放并发槽；点击播放后才按需加载 Video.js 播放器，支持复制地址、下载与全屏预览，播放器宽高比随视频元数据更新。
- 创建任务后返回 `video_id`，每 1.5s 首次轮询、之后每 2s 轮询 `https://api.agnes-ai.cn/agnesapi?video_id=...&model_name=agnes-video-2.5-flash`。
- 429、网络错误、超时和临时查询失败会按退避策略继续查询，保留原 `videoId`；只有服务端明确终态失败才进入错误状态。提交结果不确定时不会自动重试 POST，必须先经过人工确认，避免重复创建计费任务。超过 15 分钟只提示等待较久，不会丢失任务编号。
- 进度、状态、提交快照与 `videoId` 持久化，刷新页面后会继续轮询；生成成功后保留远程视频地址用于播放与导出引用。

### 共享素材库与提示词库

#### 素材库（「我的资产」`/assets`）

- **所有画布共享**：在 `/assets` 页或画布侧栏上传的图片会保存到当前浏览器的素材库，并带上缩略图与原图尺寸；在画布拖入 / 上传本地图片也会自动登记到素材库。
- **上传与浏览**：支持一次选择多张图片批量上传；素材页每页 24 个，支持按名称搜索（延迟过滤、关键词高亮、一键清空）、按最新 / 最早 / 名称排序、分页（大页数支持首页 / 末页 / 跳页）。
- **管理操作**：支持跨页选择、全选当前筛选结果、预览大图、重命名、下载、复制图片、删除单个或批量删除。批量删除按每批 80 条分块提交并显示实时进度；中途失败会保留失败项并提示已删除数量。
- **画布侧栏**：侧栏「资产」页签支持上传图片、搜索、分页（每页 8 个），点击素材即可添加到当前画布；素材库中的图片也可以作为图片节点、首尾帧或参考图使用。
- 画布与素材库按资产 ID 共享 Blob。直接删除仍被任意画布引用的素材会被阻止；只有完整引用扫描通过后才允许删除未使用记录，设置页的重复清理也会保留被项目直接引用的副本，避免误删离线字节。

#### 提示词库

- **所有画布共享**：提示词保存在 `localStorage` 的 `mcyin:prompts:library`，首次使用会写入内置默认提示词。
- **提示词管理**：在 `/assets?tab=prompts` 或画布侧栏「提示词 → 管理提示词」中新建、编辑、删除、上移 / 下移排序、恢复默认提示词（自定义提示词会保留）；支持搜索（延迟过滤、关键词高亮、一键清空）与分页（每页 8 条），搜索状态下会禁用排序并给出提示。
- **画布内使用**：侧栏「提示词」页签搜索、分页（每页 6 条）并可直接创建带提示词的文本节点；任意节点的提示词输入框支持从提示词库导入（替换 / 追加），以及把编译后的最终文本另存为提示词。提示词只导入文字内容，不会恢复节点引用关系。
- 提示词长度限制：标题 60 字符、说明 120 字符、内容 8000 字符。

### 首页、项目页、设置页

- **首页 `/`**：主题化 Hero、迷你无限画布示意、流程说明、最近画布、能力介绍、页脚。
- **项目页 `/projects`**：新建空白 / 示例画布、搜索（关键词高亮）、按更新时间 / 名称 / 节点数排序、复制、删除（带确认弹窗）、导出 / 导入 JSON（自动校验并清洗非法数据，导入的画布保留原始布局、不触发自动整理）、卡片展示节点数与更新时间。项目列表直接读取轻量项目元数据，不会为了渲染卡片扫描所有画布图片。
- **设置页 `/settings`**：
  - API Key 输入（显示 / 隐藏切换）、测试并保存、仅保存、清除 Key；全局外观主题切换（深色 / 浅色）。
  - 本地数据统计：画布数量、素材数量、提示词数量与浏览器存储占用估算。
  - 按需点击「分析可清理空间」后才执行深度扫描；只读分析，不会修改任何数据。可分别清理：
    - **画布残留**：失效项目元数据、孤立节点分块、过期项目 fallback 缓存与浏览器缓存，不删除任何画布，也不影响素材库和提示词；
    - **素材冗余**：未被任何画布引用的素材、重复素材与残留素材缓存，不删除画布，也不影响提示词。
  - 危险操作：清空全部画布（保留素材与提示词）、清空全部素材（保留画布与提示词）、重置本地存储（删除画布 / 素材 / 提示词 / 缓存并重建 IndexedDB，**保留 API Key 与主题设置**）。
- **404**：未知路由与不存在的画布均有明确提示和返回入口。

---

## 数据与隐私

| 数据           | 保存位置                                                                | 说明                                                                                            |
| -------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 画布项目       | IndexedDB `mcyin-ai-canvas`                                             | `projects` 存轻量 manifest，`project_chunks` 按节点存完整数据，`project_metas` 存项目卡片元数据 |
| 画布降级数据   | `localStorage` `mcyin:projects:fallback`                                | IndexedDB 不可用时使用；不会读取旧测试代际                                                      |
| 素材与项目媒体 | IndexedDB `assets` / `asset_summaries` 表                               | 原图与视频以 Blob 保存；列表读取不含原始字节的轻量摘要，降级键为 `mcyin:assets:fallback`        |
| 提示词库       | `localStorage` `mcyin:prompts:library`                                  | 所有画布共享                                                                                    |
| API Key        | `sessionStorage` `mcyin:sessionApiKey` 或 `localStorage` `mcyin:apiKey` | 由用户选择仅本次会话或持久保存；不进入导出文件                                                  |
| 外观主题       | `localStorage` `mcyin:theme`                                            | 深色 / 浅色                                                                                     |

- 当前测试格式：`PROJECT_SCHEMA_VERSION = 3`、`DB_VERSION = 1`。项目主记录保存位置、样式、连线与视口等轻量 manifest，节点数据拆成独立分块；图片/视频原始字节外置为 Blob。自动保存使用 revision 乐观并发控制，只重写发生变化的节点分块。
- 当前测试版不保留旧格式迁移逻辑；旧数据库或旧 localStorage 命名空间不会被自动读取或静默删除。清理画布时只处理当前命名空间中的失效元数据与孤立节点分块；发现缺块、部分恢复或扫描不完整时会锁定覆盖保存并禁止危险清理。
- **安全说明**：
  - 项目源码和构建产物中**不包含任何真实 API Key**；Key 仅按用户选择保存在当前浏览器会话或本机持久存储，不会写入项目数据、导出 JSON 或上传到任何自有服务器。持久化失败会明确提示，不会把“仅本次会话生效”显示成“已保存到本机”。
  - 请求由浏览器直接发往 `https://api.agnes-ai.cn`。请勿在公共电脑上保存 Key；使用后可在「设置」页清除。
  - 不同设备、不同域名、不同浏览器之间不共享本地数据；换域名等于换一份本地数据。
  - 如果 Key 曾出现在截图、聊天记录或公开仓库中，请到控制台吊销并重新生成。

---

## 性能与实现

- **渲染与加载**：画布启用 React Flow 可见区域渲染；运行态有独立 runId，撤销/重做会使旧任务失效；上游解析与组成员索引缓存复用。节点配置面板、提示词管理模块、侧栏素材 / 提示词页签、图片灯箱视频播放器均按需懒加载；生产构建按第三方运行时和页面边界拆包。
- **图片链路**：批量上传使用 Web Worker 池生成缩略图并读取原图尺寸；可识别 PNG/JPEG/WebP 在解码前检查文件头预算，统一限制 4000 万像素、单边 20000 像素，主线程回退不执行全分辨率 PNG 重编码。普通缩放显示缩略图，放大到 `1.3x` 以上才切换原图，灯箱 / 下载 / 导出使用原图。
- **大 JSON 与文本**：大项目导入在模块 Worker 中解析并做完整 schema 规范化，导出在 Worker 中序列化；文本 SSE 在独立解析层跨分片处理事件与 `[DONE]`，渲染按 animation frame 合并，普通 JSON 响应保留回退。
- **视频与下载**：视频节点预览限制元数据并发，播放器点击后才加载；进度使用独立外部 store。远端下载支持 AbortSignal、超时、Content-Length 预检、流式大小预算与进度，跨域受限时会明确说明只能打开原地址，不宣称已保存。
- **存储与列表**：项目列表只读 `project_metas`；素材列表只读独立 `asset_summaries`，完整素材记录使用 LRU 缓存（最多 3 条）；自动保存使用 650ms 防抖、revision 冲突保护、失败重试与节点分块差异写入，媒体字节转换在 IndexedDB 事务外完成。
- **存储深度分析**：游标扫描同时核对 manifest 预期节点与实际分块；缺块或扫描失败不会返回可删除 ID。素材先按大小/指纹分桶，再以 1 MiB 分块逐字节比较 Blob，直接资产 ID 引用具有删除保护，可清理字节按最终 ID 集合计算。
- **搜索与分页**：素材库、提示词管理、侧栏资产 / 提示词与项目页使用 `useDeferredValue` + 预建小写索引字段；大页数分页提供首页 / 末页 / 跳页。
- **删除与可访问性**：批量删除按 80 条分块并报告真实成功/失败 ID；通用弹窗有焦点圈定、Escape、焦点恢复、滚动锁计数和嵌套栈，右键菜单与 `@` 提及支持键盘导航，移动端抽屉具有 dialog 语义。

---

## 项目结构

```
mcyin-ai-canvas/
├─ app/
│  ├─ routes.ts / root.tsx        # 路由表与根布局（<html data-theme="dark">）
│  ├─ routes/                     # home / projects / canvas / assets / settings / not-found
│  ├─ components/
│  │  ├─ assets/                  # 素材网格、工具栏、预览 / 重命名弹窗、useAssetLibrary / Browser / Actions
│  │  ├─ prompts/                 # 提示词管理器、表单、导入弹窗、提示词输入框操作
│  │  ├─ settings/                # API Key、本地数据统计、画布 / 素材清理卡片与危险操作
│  │  ├─ canvas/                  # CanvasEditor、VideoPlayer、节点、边、工具条、侧栏、配置面板
│  │  │  ├─ nodes/                # NoteNode / TextNode / ImageNode / VideoNode / GroupNode / NodeShell
│  │  │  ├─ panels/               # 文本 / 图片 / 视频配置面板（含 image / video 子模块）
│  │  │  ├─ side/                 # 侧栏节点 / 资产 / 提示词 / 搜索页签
│  │  │  ├─ hooks/                # 生成任务、画布编辑、视频轮询、预览队列等
│  │  │  ├─ chrome/ / menus/ / modals/
│  │  ├─ projects/                # 项目页内容与项目操作
│  │  ├─ home/                    # 首页各区块
│  │  ├─ ui/                      # Button、Select、Modal、ConfirmDialog、SearchField、Pagination、HighlightText
│  │  └─ ApiKeyModal、TopNav、ProjectCard、Logo、SiteFooter
│  ├─ context/                    # ApiKeyContext、ProjectsContext、ToastContext、ThemeContext
│  ├─ lib/
│  │  ├─ agnes/                   # Agnes API 客户端、请求构造、视频任务与轮询
│  │  ├─ graph/ / groups/         # 连线校验、上游上下文、分组几何与拖入吸附
│  │  ├─ layout/ / prompt/        # 自动整理布局、提示词编译与引用解析
│  │  ├─ storage/                 # IndexedDB / localStorage 存储模块
│  │  │  ├─ db.ts / constants.ts  # 数据库与存储键
│  │  │  ├─ project-store / project-chunks / project-metadata / project-fallback
│  │  │  ├─ asset-store / asset-record / asset-record-cache / asset-summary-cache / asset-fallback
│  │  │  ├─ prompt-store.ts       # 全局提示词库
│  │  │  ├─ storage-scan*.ts / storage-metrics.ts / media-fingerprint-worker.ts
│  │  │  └─ maintenance.ts / cursor-batch.ts / breakdown.ts / events.ts
│  │  ├─ image-data.ts / local-image-upload.ts / canvas-upload-layout.ts
│  │  ├─ history.ts / history-snapshot.ts / clipboard.ts / shortcuts.ts
│  │  ├─ constants.ts / types.ts / utils.ts / usePagination.ts
│  └─ app.css                     # Tailwind v4 主题（含浅色主题）、节点 / 连线 / 播放器样式
├─ public/                        # favicon / PNG 图标 / site.webmanifest / assets/samples 示例媒体
└─ react-router.config.ts (ssr: false)
```

### 数据模型速览

- 节点种类：`note | text | image | video | group`；节点间通过 `out → in` 的有向边连接；组内成员通过 `data.groupId` 关联。
- 文本节点字段：`prompt / thinking / result / texts / primaryTextId / status / error / usage / elapsedMs / title`。
- 图片节点字段：`prompt / size / ratio / images / primaryImageId / naturalWidth / naturalHeight / status ...`；`images` 槽位含 `assetId / blob / url / previewUrl / remoteUrl / origin / naturalWidth / naturalHeight`，显示层通过共享对象 URL 或轻量缩略图恢复。
- 视频节点字段：`prompt / mode / seconds / aspectRatio / firstFrame / lastFrame / refImageUrlInput / refAudioUrlsInput / taskId / videoId / videoAssetId / videoBlob / remoteVideoUrl / status / progress / videoUrl / resultRequest ...`；提交快照与媒体状态随项目保存。
- 分组节点字段：`title`；项目设置字段：`settings.backgroundMode / showImageInfo / theme`；项目带 `revision`，新建项目可能有一次性标记 `initialAutoLayoutPending`，导入项目时会被清除。
- 素材记录：`CanvasAssetRecord { id, name, dataUrl, blob?, kind?, byteSize?, previewUrl?, naturalWidth?, naturalHeight?, createdAt }`；列表使用不含 `dataUrl/blob` 的 `CanvasAssetSummary`。
- 提示词记录：`PromptLibraryItem { id, title, description, prompt, createdAt, updatedAt }`。
- 复制节点保留已生成结果；视频副本清除旧 `taskId/videoId` 和提交状态，避免继续轮询原任务；历史快照不记录临时控制器等运行态字段。

---

## 部署

本项目是纯静态 SPA（`react-router.config.ts` 中 `ssr: false`），**不需要 Node 渲染服务器或后端服务**。根路径部署不需要环境变量；子路径部署通过可选 `VITE_BASE_PATH` 同时设置 Vite `base` 与 Router `basename`。构建命令：

```bash
npm run build   # 产物位于 build/client/
```

`build/client/` 内包含 `index.html` 与带哈希的 `assets/` 等静态资源。由于使用前端路由（`/projects`、`/canvas/:projectId`、`/assets`、`/settings`），**所有托管方式都需要把未匹配的路径回退到 `index.html`**（SPA fallback）。注意应用内“我的资产”页面路径是 `/assets`（无尾斜杠），与 Vite 的静态资源目录 `/assets/` 同名；托管平台应保证已存在的静态文件优先返回，未命中时再回退 `index.html`。

### 1. 本地 / 内网预览

```bash
npm run preview            # vite preview，默认 http://127.0.0.1:4173
npx serve build/client     # 或任意静态服务器
```

子路径构建的本地预览必须让 `npm run build` 与 `npm run preview` 使用相同的 `VITE_BASE_PATH`；否则 HTML 会请求带前缀的 JS，而预览服务器仍按根路径返回 404。

### 2. Nginx（自建服务器 / 云主机）

把 `build/client` 内的文件上传到站点目录（例如 `/var/www/mcyin-ai-canvas`）：

```nginx
server {
    listen 80;
    server_name example.com;
    root /var/www/mcyin-ai-canvas;
    index index.html;

    # 非哈希示例资源可能同名替换，只能短缓存并允许重新验证。
    location /assets/samples/ {
        expires 1h;
        add_header Cache-Control "public, max-age=3600, must-revalidate";
        try_files $uri =404;
    }

    # 其余构建资源文件名带内容哈希，可长期缓存。
    location /assets/ {
        expires 365d;
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

建议配合 HTTPS（如 Certbot / 云厂商证书），保证剪贴板、媒体下载、PWA 等浏览器能力完整可用，并让示例媒体补全为可公网访问的地址。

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

也可以在 Netlify 控制台的 Build settings 中填写构建命令与发布目录，并在 Redirects/Rewrites 中添加同样的回退规则。

### 5. Cloudflare Pages

- 构建命令：`npm run build`；输出目录：`build/client`；Node.js 版本 ≥ 22。
- 只要输出目录中**没有**顶层 `404.html`，Cloudflare Pages 会自动按 SPA 处理，将所有未匹配请求回退到 `/`（即 `index.html`），无需额外配置。

### 6. Cloudflare Workers（静态资源托管）

使用 Cloudflare Workers 的静态资源（Assets）能力托管 `build/client`，无需 Worker 脚本代码。在 `wrangler.jsonc` 中配置：

```jsonc
{
  "name": "ai-canvas",
  "compatibility_date": "2026-01-01",
  "assets": {
    "directory": "./build/client",
    "not_found_handling": "single-page-application",
  },
}
```

如需为带哈希的静态资源设置长缓存、避免 `index.html` 被长期缓存，可在 `public/_headers` 中添加（构建时会复制到 `build/client/_headers`）：

```text
/assets/samples/*
  Cache-Control: public, max-age=3600, must-revalidate
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/index.html
  Cache-Control: no-cache
```

托管平台若叠加多条匹配规则，应确认更具体的 `/assets/samples/*` 最终覆盖通用 `/assets/*`；否则只为带哈希的实际构建文件名配置长缓存。

然后构建并部署：

```bash
npm run build
npx wrangler deploy
```

### 7. 对象存储 + CDN（阿里云 OSS / 腾讯云 COS / AWS S3 等）

1. 将 `build/client` 内的全部文件上传到 Bucket。
2. 开启静态网站托管：默认首页设为 `index.html`。
3. 配置回退 / 路由规则：未命中文件的请求（403/404）返回 `index.html`（状态码 200），避免刷新 `/projects`、`/canvas/xxx`、`/assets` 出现 404。
4. 仅为文件名带内容哈希的构建资源设置长缓存（可 `immutable`）；`/assets/samples/` 是非哈希示例资源，只能短缓存并允许重新验证；`index.html` 设为不缓存或短缓存，保证发版后及时更新。

### 8. GitHub Pages

- 根路径托管（`https://<用户名>.github.io/` 或自定义域名）可直接构建。项目子路径（`https://<用户名>.github.io/<仓库名>/`）需在构建时设置 `VITE_BASE_PATH=/<仓库名>/`，该值会同时驱动 Vite `base`、React Router `basename`、站点图标与示例媒体；manifest 使用相对 `start_url/scope`。
- 由于是 SPA 路由，需提供 `404.html` 回退（可复制构建后的 `index.html` 为 `404.html`），否则刷新 `/canvas/xxx`、`/assets` 等地址会 404；若托管平台不回写 base 路径，还需按其 SPA 重定向规则保留当前仓库前缀。

**部署注意事项**

- 构建产物不包含 API Key；Key 只保存在访问者浏览器的 `localStorage` 中，由浏览器直接请求 Agnes AI。
- 所有项目、素材和提示词数据保存在访问者浏览器的本地存储中，不同设备、不同域名之间不共享；换域名等于换一份本地数据。
- 建议使用 HTTPS 部署，并把站点放在域名根路径下（见上文子路径说明）。

---

## 常见问题

- **视频创建返回 429 / 503 `video_queue_full`**：这是 Agnes 免费额度 / 队列的限流行为，等待后重试即可；画布会保留提示词与设置。
- **视频参考使用本地图片报错**：视频接口只接受公网 `http(s)` 图片 / 音频；请先用图片节点生成（结果是公网 URL），或在参考图输入框粘贴公网地址。文本 / 图片接口仍可使用本地 Data URI。
- **图片节点自己上传的图为什么没有参与生成**：图片节点自身的主图与上传底图默认不提交，需要在提示词中 `@` 引用对应的 `<Picture N>`；从上游连线进入的图片会自动参与。
- **首尾帧模式为什么没有比例选项**：接口不支持且会返回 400，输出比例跟随输入图片，详见上文。
- **刷新后视频还在生成**：视频任务状态已持久化，页面会按 `video_id` 自动继续轮询。
- **为什么打开示例或新建画布后布局变了**：新建画布和示例首次打开会按连线自动整理一次；导入的 JSON 画布不会自动整理，保留原始布局。
- **素材库和提示词库会随画布导出吗**：不会。画布 JSON 导出只包含画布节点 / 连线（节点内嵌图片会随节点导出），素材库与提示词库是独立的浏览器本地数据，API Key 也不会导出。
- **设置页清理数据会删什么**：画布残留与素材冗余清理互不影响，分析阶段只读；清空全部画布保留素材与提示词，清空全部素材保留画布与提示词，重置本地存储才清空三者并重建数据库，但保留 API Key 与主题。
- **想换一台电脑继续画**：在项目页导出画布 JSON，再在新电脑导入；导出文件不包含 API Key，新环境需重新设置 Key，素材库 / 提示词库需要在各自设备上单独维护。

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
