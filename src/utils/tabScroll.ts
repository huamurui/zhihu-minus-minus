export interface TabRevealInput {
  /** 标签栏当前的水平滚动位置。 */
  offset: number;
  viewport: number;
  content: number;
  start: number;
  end: number;
  /** 需要移动时，旁边标签露出的宽度，提示还能继续滑。 */
  peek: number;
}

/**
 * 标签已经完整显示时保持原位；被边缘挡住时只移到刚好完整显示，并露出旁边标签
 * 的一小截。每次都居中会让整条标签栏来回移动，同一位置再点就点到别的标签。
 */
export function getTabRevealOffset({
  offset,
  viewport,
  content,
  start,
  end,
  peek,
}: TabRevealInput): number {
  if (viewport <= 0) return offset;
  const max = Math.max(0, content - viewport);
  let next = offset;
  if (start < offset || end - start > viewport) {
    next = end - start > viewport ? start : start - peek;
  } else if (end > offset + viewport) {
    next = Math.min(start, end + peek - viewport);
  }
  return Math.max(0, Math.min(next, max));
}
