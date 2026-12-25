/**
 * 首页 Pager 的页与底部栏按钮的对应关系。首页的各个分区（关注、推荐、热榜…）
 * 共用第一个「首页」按钮，之后依次是「发布」「我的」。
 */
export function getBottomSlot(tabs: readonly string[], page: number): number {
  'worklet';
  const tab = tabs[page];
  let homeCount = 0;
  for (const item of tabs) {
    if (item !== 'publish' && item !== 'profile') homeCount += 1;
  }
  const homeSlots = homeCount > 0 ? 1 : 0;
  if (tab === 'publish') return homeSlots;
  if (tab === 'profile') return homeSlots + (tabs.includes('publish') ? 1 : 0);
  return 0;
}

/**
 * Pager 滚动位置对应的底部按钮位置，以按钮为单位。拖动停在两页之间时按比例
 * 插值，胶囊和图标颜色都跟着它走；超出首尾时停在首尾。
 */
export function getBottomSlotPosition(
  tabs: readonly string[],
  position: number,
): number {
  'worklet';
  const last = tabs.length - 1;
  if (last < 0) return 0;
  const clamped = Math.min(Math.max(position, 0), last);
  const lower = Math.floor(clamped);
  const upper = Math.min(lower + 1, last);
  const from = getBottomSlot(tabs, lower);
  const to = getBottomSlot(tabs, upper);
  return from + (to - from) * (clamped - lower);
}

/** 从当前位置直接跳到目标按钮时，某个按钮是不是只是路过。 */
export function isPassingBottomSlot(
  slotPosition: number,
  target: number,
  slot: number,
): boolean {
  return (slotPosition - slot) * (target - slot) < 0;
}

/**
 * 某个按钮的选中程度：胶囊正好在它上面为 1，离开一个按钮宽度以上为 0。
 * passing 为 1 表示胶囊只是路过，按钮不亮。
 */
export function getBottomSlotActiveness(
  slotPosition: number,
  slot: number,
  passing = 0,
): number {
  'worklet';
  return Math.max(0, 1 - Math.abs(slotPosition - slot)) * (1 - passing);
}
