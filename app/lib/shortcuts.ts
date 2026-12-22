export type ShortcutItem = { keys: string[]; label: string };
export type ShortcutGroup = { title: string; items: ShortcutItem[] };

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "画布与选择",
    items: [
      { keys: ["拖动空白"], label: "平移画布（默认移动模式）" },
      { keys: ["Space / Ctrl", "拖动"], label: "临时切换选择 / 移动" },
      { keys: ["选择模式", "拖动空白"], label: "框选多个节点" },
      { keys: ["Shift / Ctrl", "点击"], label: "追加或取消选择节点" },
      { keys: ["Ctrl / Cmd", "A"], label: "全选节点" },
      { keys: ["滚轮"], label: "缩放画布" },
      { keys: ["中键", "拖动"], label: "平移画布" },
      { keys: ["双击空白"], label: "打开节点创建菜单" },
      { keys: ["右键"], label: "节点 / 连线 / 空白菜单" },
      { keys: ["Delete / Backspace"], label: "删除选中节点或连线" },
      { keys: ["Esc"], label: "取消选择并关闭浮层" },
    ],
  },
  {
    title: "编辑与历史",
    items: [
      { keys: ["Ctrl / Cmd", "Z"], label: "撤销" },
      { keys: ["Ctrl / Cmd", "Shift", "Z"], label: "重做" },
      { keys: ["Ctrl / Cmd", "Y"], label: "重做" },
      { keys: ["Ctrl / Cmd", "C"], label: "复制选中节点" },
      { keys: ["Ctrl / Cmd", "V"], label: "粘贴节点或系统剪贴板内容" },
      { keys: ["Ctrl / Cmd", "G"], label: "将选中节点打组" },
      { keys: ["Ctrl / Cmd", "Shift", "G"], label: "解散选中的组" },
    ],
  },
  {
    title: "节点与连线",
    items: [
      { keys: ["拖动节点"], label: "移动节点，拖入组自动归属" },
      { keys: ["拖拽连接点"], label: "连线，拖到空白可引用生成新节点" },
      { keys: ["双击标题"], label: "修改节点名称" },
      { keys: ["拖入图片 / 文本文件"], label: "上传为图片节点或便签" },
      { keys: ["选中连线", "Delete"], label: "断开连线" },
    ],
  },
];

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (
    target.closest(
      "input,textarea,select,[contenteditable]:not([contenteditable='false'])",
    )
  )
    return true;
  if (
    target.closest(
      "[role='textbox'],[role='searchbox'],[role='combobox'],[role='spinbutton']",
    )
  )
    return true;
  return Boolean(target.closest("[data-canvas-shortcuts-ignore]"));
}
