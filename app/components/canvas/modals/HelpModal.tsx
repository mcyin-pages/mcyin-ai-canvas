import {
  CornerDownLeft,
  Info,
  Layers3,
  MousePointer2,
  Unplug,
} from "lucide-react";
import { Modal } from "../../ui/Modal";
import { SHORTCUT_GROUPS } from "../../../lib/shortcuts";

export function HelpModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="画布指南与快捷键"
      subtitle="像搭积木一样，把文本、图片和视频串成一条创作流水线。"
      testId="help-modal"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-xl border border-ink-700/80 bg-ink-900/50 p-4">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-sand-100">
            <MousePointer2 size={15} className="text-brand-300" />
            画布操作
          </h3>
          <ul className="mt-2.5 space-y-2 text-[12.5px] leading-relaxed text-sand-400">
            <li>
              默认移动模式：在空白处拖拽平移画布；按住 Space 或 Ctrl
              临时切换为选择 /
              框选，也可点击底部工具栏切换工具；中键拖动也可平移。
            </li>
            <li>
              点击节点选中后，在节点下方弹出配置面板；双击节点标题可改名。
            </li>
            <li>
              从节点右侧圆点拖到下一个节点左侧圆点即可连线；拖到空白处可快速创建并连接下游节点。
            </li>
            <li>
              双击空白处或右键空白处可快速创建节点；右键节点 /
              连线打开对应菜单。
            </li>
            <li>
              选中多个节点后按 Ctrl/Cmd+G
              打组，拖动组可整体移动，拖入组会自动归属。
            </li>
          </ul>
        </section>

        <section className="rounded-xl border border-ink-700/80 bg-ink-900/50 p-4">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-sand-100">
            <Unplug size={15} className="text-brand-300" />
            断开连线
          </h3>
          <ul className="mt-2.5 space-y-2 text-[12.5px] leading-relaxed text-sand-400">
            <li>点击任意连线，线条会高亮并在中点出现「断开」按钮。</li>
            <li>
              点击「断开」即可移除连线，不影响节点内容；悬停连线也会显示断开按钮，双击连线可直接断开。
            </li>
            <li>
              选中连线后，拖动两端的圆点可以把连线改接到其他节点（同样会校验循环与重复连线）。
            </li>
            <li>也可以选中连线后按 Delete / Backspace 或右键断开。</li>
            <li>断开下游节点后，上游的图片 / 文本不再自动作为参考输入。</li>
          </ul>
        </section>

        <section className="rounded-xl border border-ink-700/80 bg-ink-900/50 p-4">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-sand-100">
            <Layers3 size={15} className="text-brand-300" />
            节点如何“传递”内容
          </h3>
          <ul className="mt-2.5 space-y-2 text-[12.5px] leading-relaxed text-sand-400">
            <li>
              便签 / 文本结果 → 作为下游文本、图片、视频的上游语境或提示词。
            </li>
            <li>
              图片节点 → 自动成为下游图片节点的参考图（图生图 / 多图合成）。
            </li>
            <li>图片节点 → 自动成为下游首尾帧 / 参考视频的公开图片素材。</li>
            <li>组作为连线起点时，会把组内所有成员节点作为上游输入。</li>
            <li>
              在提示词输入框输入 @ 可引用上游节点：便签 /
              文本内容内联注入，图片作为参考图，分组聚合组内成员；图片、文本节点会把参考图片列为{" "}
              <code className="font-mono text-[10px] text-brand-200">
                &lt;Picture N&gt;
              </code>{" "}
              候选（图片节点自身的主图和上传底图默认不参与生成，必须在提示词中 @
              引用对应的{" "}
              <code className="font-mono text-[10px] text-brand-200">
                &lt;Picture N&gt;
              </code>{" "}
              后才会作为参考图提交；连线图片与额外引用自动参与，排在前面并保持连续编号），视频节点还会把参考素材（含填写的图片
              / 音频 URL）列为候选，插入{" "}
              <code className="font-mono text-[10px] text-brand-200">
                &lt;Picture N&gt;
              </code>{" "}
              /{" "}
              <code className="font-mono text-[10px] text-brand-200">
                &lt;Audio N&gt;
              </code>
              ，上游文本与便签同样可选。视频参考图片会按提交顺序合并显示：上游连线图片在前，填写的
              URL 图片排在后面，并随输入自动更新编号。
            </li>
            <li>
              本地 Data URI 图片可用于文 / 图接口，但视频接口只接受公网 http(s)
              地址。
            </li>
          </ul>
        </section>

        <section className="rounded-xl border border-brand-300/20 bg-brand-300/[0.05] p-4">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-brand-100">
            <Info size={15} className="text-brand-300" />
            首尾帧模式与比例
          </h3>
          <ul className="mt-2.5 space-y-2 text-[12.5px] leading-relaxed text-sand-300">
            <li>
              首尾帧模式
              <strong className="text-brand-100">不会提交 aspect_ratio</strong>
              ，输出宽高比跟随输入图片；接口会拒绝该字段（HTTP 400）。
            </li>
            <li>
              文生 / 参考模式使用画幅比例下拉框，Flash 固定输出
              720P；系统根据是否提供参考图片或参考音频，自动判断按文生视频还是参考生成提交。
            </li>
            <li>
              首尾帧至少提供首帧或尾帧之一；不填 URL 时按连线顺序自动取第 1 / 2
              张公网图片。
            </li>
            <li>
              参考生成可在提示词中用{" "}
              <code className="font-mono text-[10px] text-brand-200">
                &lt;Picture N&gt;
              </code>{" "}
              指代参考图片、
              <code className="font-mono text-[10px] text-brand-200">
                &lt;Audio N&gt;
              </code>{" "}
              指代参考音频。
            </li>
            <li>
              参考生成最多 5 张参考图片、3 段参考音频（Flash 限制），连接超过 5
              张公网图片时会被拦截提示。
            </li>
            <li>
              首尾帧模式不支持在提示词中用 @
              引用图片或分组，请直接连接图片作为首 / 尾帧。
            </li>
            <li>
              视频任务异步执行：每 2
              秒查询一次，完成或失败后自动停止；刷新页面后会继续查询。
            </li>
          </ul>
        </section>
      </div>

      <section className="mt-3 rounded-xl border border-ink-700/80 bg-ink-900/50 p-4">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold text-sand-100">
          <Unplug size={15} className="text-brand-300" />
          连线规则速查
        </h3>
        <ul className="mt-2.5 grid gap-2 text-[12px] leading-relaxed text-sand-400 sm:grid-cols-2">
          <li>
            可作上游：便签、文本、图片、分组（分组会把组内所有成员作为输入）。
          </li>
          <li>可作下游：文本、图片、视频；便签与分组不能接收上游连线。</li>
          <li>视频节点不能作为上游（Agnes 视频接口不支持参考视频）。</li>
          <li>组不能连接自己的组内成员；同一对节点只能连一条线。</li>
          <li>
            不能连接自身，也不能形成循环连线（目标已是上游来源时会被拒绝）。
          </li>
          <li>
            图片 → 视频只接受公网 http(s) 图片；本地 Data URI 会被忽略并提示。
          </li>
          <li>从下游节点左侧输入端口拖到空白，可反向创建并连接上游节点。</li>
        </ul>
      </section>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {SHORTCUT_GROUPS.map((group) => (
          <section
            key={group.title}
            className="rounded-xl border border-ink-700/70 bg-ink-950/45 p-3.5"
          >
            <h4 className="text-[12px] font-semibold text-sand-100">
              {group.title}
            </h4>
            <ul className="mt-2 space-y-1.5">
              {group.items.map((item) => (
                <li
                  key={`${group.title}-${item.label}`}
                  className="flex items-start justify-between gap-2 text-[10.5px] text-sand-400"
                >
                  <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
                    {item.keys.map((key, index) => (
                      <span
                        key={`${key}-${index}`}
                        className="inline-flex items-center gap-1"
                      >
                        {index > 0 && <span className="text-sand-600">+</span>}
                        <kbd className="rounded border border-ink-600 bg-ink-800 px-1 py-0.5 font-mono text-[9.5px] text-sand-200">
                          {key}
                        </kbd>
                      </span>
                    ))}
                  </span>
                  <span className="shrink-0 text-right text-sand-500">
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-ink-700/70 bg-ink-950/45 px-4 py-3 text-[11.5px] text-sand-400">
        <span className="inline-flex items-center gap-1.5">
          <CornerDownLeft size={13} className="text-sand-500" />
          <kbd className="rounded border border-ink-600 bg-ink-800 px-1.5 py-0.5 font-mono text-[10px] text-sand-200">
            Esc
          </kbd>
          取消选择并关闭浮层
        </span>
        <span className="text-sand-500">
          所有作品与 API Key 只保存在当前浏览器。
        </span>
      </div>
    </Modal>
  );
}
