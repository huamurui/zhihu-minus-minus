export interface TabStrip {
  viewport: number;
  content: number;
  tabs: readonly { x: number; width: number }[];
}

/** 上一次停下时选中的标签，和那时标签栏滚到的位置。 */
export interface TabAnchor {
  page: number;
  offset: number;
}

/**
 * 选中某个标签时标签栏该停在哪：左右相邻的两个都要完整露出来，提示还能往哪边
 * 滑；已经露着就不动。每次都居中会让整条标签栏来回移动，同一位置再点就点到别的
 * 标签。窄到放不下三个时才居中。
 */
export function getTabRestOffset(
  offset: number,
  page: number,
  { viewport, content, tabs }: TabStrip,
): number {
  'worklet';
  const tab = tabs[page];
  if (!tab || viewport <= 0) return offset;
  const first = tabs[page - 1] ?? tab;
  const last = tabs[page + 1] ?? tab;
  const start = first.x;
  const end = last.x + last.width;
  let next = offset;
  if (end - start > viewport) next = tab.x + (tab.width - viewport) / 2;
  else if (start < offset) next = start;
  else if (end > offset + viewport) next = end - viewport;
  return Math.max(0, Math.min(next, content - viewport));
}

/** 翻页到一半时标签栏的位置：从停下的地方到下一处，按翻过的比例走。 */
export function followTabs(
  anchor: TabAnchor,
  progress: number,
  strip: TabStrip,
): { anchor: TabAnchor; offset: number } {
  'worklet';
  const target = Math.max(0, Math.min(progress, strip.tabs.length - 1));
  let { page, offset } = anchor;
  // 滑得快时一帧能翻过不止一页。
  while (target >= page + 1) {
    page += 1;
    offset = getTabRestOffset(offset, page, strip);
  }
  while (target <= page - 1) {
    page -= 1;
    offset = getTabRestOffset(offset, page, strip);
  }
  const rest = { page, offset };
  if (target === page) return { anchor: rest, offset };
  const next = getTabRestOffset(
    offset,
    target > page ? page + 1 : page - 1,
    strip,
  );
  return {
    anchor: rest,
    offset: offset + (next - offset) * Math.abs(target - page),
  };
}
