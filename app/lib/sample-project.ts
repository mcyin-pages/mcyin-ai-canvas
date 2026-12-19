import type { Project } from "./types";
import { uid } from "./utils";
import { PROJECT_SCHEMA_VERSION } from "./projects-schema";
import {
  createImageNode,
  createNoteNode,
  createTextNode,
  createVideoNode,
  defaultImageData,
  defaultTextData,
  defaultVideoData,
  makeEdge,
} from "./node-factories";
export function createSampleProjectRecord(options: {
  id?: string;
  name?: string;
  now?: number;
} = {}): Project {
  const now = options.now ?? Date.now();
  const id = options.id ?? uid("canvas");
  // Phones are portrait and narrow, so a horizontal 4-column flow would either be
  // clipped or shrunk to an unreadable zoom. Stack it vertically instead and let
  // the canvas auto-fit the whole flow on first open (no hard-coded viewport).
  const compactLayout =
    typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches;
  const note = createNoteNode(
    compactLayout ? { x: 20, y: 20 } : { x: 40, y: 150 },
    {
      title: "灵感脚本 · 琥珀雨夜",
      content:
        "雨后初晴的未来城市，暖金色霓虹倒映在湿润的石板路上。一位穿琥珀色风衣的旅人停在街角，抬头望向缓缓亮起的巨幅光影。",
    },
    "sample-note",
  );
  const sampleTextContent =
    "**镜头一 · 低角度，贴地缓推**\n\n黑场。先听见一滴水从檐角坠入水洼，\"嗒\"，涟漪荡开，把一整条街倒扣在碎裂的暖光里。镜头贴地四指宽，沿湿石板向前滑——每一块砖都亮着，像一池熔化的琥珀。远处，未来城市的轮廓在雨雾中浮起：悬浮的磁轨弧、半透明幕墙的塔楼群，尚未完全褪去的云层从缝隙间漏下一线夕光，把整条街染成蜂蜜色。\n\n**镜头二 · 中景，缓慢上摇**\n\n街角。镜头从水洼反射中升起，越过一只沾了雨珠的皮靴，沿琥珀色风衣的下摆向上滑——面料被水汽洇深，扣子间还凝着细密的水珠。旅人没有伞，肩线微微前倾，像是被什么拽住了脚步。他停在两家店铺之间的窄缝里，身后是蒸腾的白雾，身前是整条被霓虹浸透的长街。\n\n**镜头三 · 跟随仰角，一镜到底**\n\n他的下颌抬起。镜头跟着他视线上摇——先掠过头顶交错的光缆和悬停的清洁无人机，再越过三层楼的暖金色招牌，最后落在那面横跨天际的巨幅光影上。它正在亮：从底部一条细线开始，像日食的金环逐帧展开，将整片夜幕撕开一道发光的裂口。光倾泻下来，先打湿了他风衣的领口，再漫过鼻梁、眉骨，把半张脸泡进蜜色的光里，另一半沉在对面暗紫的楼影中。\n\n他呼吸轻了一下。风把一缕湿发吹到颊边，他没有去拨。\n\n**镜头四 · 拉远，高角度俯拍，长定**\n\n画面缓缓抬升。旅人在街角缩成一个琥珀色的小剪影，被巨幅光映成一条亮边。脚下的水洼把天光、霓虹、他本人的倒影揉成一团，雨停了，但城市还在滴。远处又一声\"嗒\"。\n\n切黑。";
  const sampleTextUsage = { promptTokens: 148, completionTokens: 746, totalTokens: 894 };
  const text = createTextNode(
    compactLayout ? { x: 20, y: 340 } : { x: 470, y: 136 },
    {
      ...defaultTextData(
        "把便签里的灵感扩写成一段的电影感画面描述，突出主体、环境、光影和镜头运动，语言凝练有画面感",
      ),
      result: sampleTextContent,
      texts: [
        {
          id: "sample-text-1",
          content: sampleTextContent,
          createdAt: now,
          usage: sampleTextUsage,
          elapsedMs: 6147,
        },
      ],
      primaryTextId: "sample-text-1",
      status: "success",
      thinking: true,
      usage: sampleTextUsage,
      elapsedMs: 6147,
    },
    "sample-text",
  );
  const sampleImageUrl = "https://ai-canvas.mcyin.com/assets/samples/sample.png";
  const image = createImageNode(
    compactLayout ? { x: 20, y: 790 } : { x: 940, y: 118 },
    defaultImageData("", {
      size: "4K",
      ratio: "16:9",
      status: "success",
      imageUrl: sampleImageUrl,
      images: [{ id: "sample-image-1", url: sampleImageUrl, createdAt: now }],
      primaryImageId: "sample-image-1",
      source: "generated",
      usedRefs: 0,
      elapsedMs: 20497,
    }),
    "sample-image",
  );
  const video = createVideoNode(
    compactLayout ? { x: 20, y: 1100 } : { x: 1410, y: 118 },
    defaultVideoData({
      prompt: "",
      mode: "keyframe",
      seconds: "12",
      aspectRatio: "16:9",
      status: "success",
      progress: 100,
      videoUrl: "https://ai-canvas.mcyin.com/assets/samples/sample.mp4",
      taskId: "task_9W3O4cLUePP7iNHQriO4pcnxlZPugE8n",
      videoId: "task_9W3O4cLUePP7iNHQriO4pcnxlZPugE8n",
      startedAt: 1797557505940,
      submittedMode: "keyframe",
      submittedSeconds: "12",
      elapsedMs: 484461,
    }),
    "sample-video",
  );

  return {
    id,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: options.name ?? "示例流程 · 琥珀雨夜",
    createdAt: now,
    updatedAt: now,
    nodes: [note, text, image, video],
    edges: [
      makeEdge("sample-note", "sample-text", "sample-edge-1", 1797557185063),
      makeEdge("sample-image", "sample-video", "sample-edge-3", 1797557185063),
      makeEdge("sample-text", "sample-image", "edge_b42b8f8d", 1797557228073),
      makeEdge("sample-text", "sample-video", "edge_d3ca745b", 1797557451704),
    ],
    // The desktop sample opens with a hand-tuned framing; on narrow screens leave
    // the viewport empty so React Flow fits the vertical flow to the screen.
    viewport: compactLayout ? undefined : { x: 612, y: 131, zoom: 1 },
    template: "sample",
  };
}
