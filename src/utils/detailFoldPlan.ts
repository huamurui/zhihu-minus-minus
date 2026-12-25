/** 留下的几行至少还露出这么多行，才算「看得见」。 */
const MIN_KEPT_LINES = 2;

export interface DetailCollapseGeometry {
  /** 收起后留下的几行到哪里为止，按现在屏幕上的位置算。 */
  keptBottom: number;
  /** 一行多高。 */
  lineHeight: number;
  /** 收起后会变矮多少。 */
  clippedHeight: number;
  /** 标题栏下沿。 */
  viewTop: number;
  /** 屏幕底边。 */
  screenBottom: number;
  /** 现在的滚动位置，以及能滚到的最大位置。 */
  offset: number;
  maxOffset: number;
}

export interface DetailCollapsePlan {
  /** 谁不动：留下的几行，或者「收起」按钮和它下面的内容。 */
  anchor: 'kept' | 'tail';
  /** 滚动位置要改多少，不大于 0。 */
  shift: number;
  /** 按钮和下面的内容要往上滑多少。 */
  slide: number;
  /** 滚动位置改好以后，留下的几行到屏幕上哪里为止。 */
  keptBottom: number;
}

/**
 * 收起问题描述后停在哪。
 *
 * 前几行还看得见，就让它们不动；看不见，就让按钮和下面的内容不动。页面到顶了没法再
 * 退时，按钮滑完剩下的距离。每样东西只往一个方向动一次。
 */
export function planDetailCollapse({
  keptBottom,
  lineHeight,
  clippedHeight,
  viewTop,
  screenBottom,
  offset,
  maxOffset,
}: DetailCollapseGeometry): DetailCollapsePlan {
  const anchor =
    keptBottom - viewTop >= MIN_KEPT_LINES * lineHeight ? 'kept' : 'tail';
  const wanted = anchor === 'kept' ? offset : offset - clippedHeight;
  const target = Math.max(
    0,
    Math.min(wanted, Math.max(0, maxOffset - clippedHeight)),
  );
  const shift = target - offset;
  const settled = keptBottom - shift;
  return {
    anchor,
    shift,
    slide: Math.max(0, Math.min(clippedHeight + shift, screenBottom - settled)),
    keptBottom: settled,
  };
}

/** 展开时，按钮和下面的内容往下滑多少；滑出屏幕就不用再动。 */
export function planDetailExpand({
  keptBottom,
  clippedHeight,
  screenBottom,
}: Pick<
  DetailCollapseGeometry,
  'keptBottom' | 'clippedHeight' | 'screenBottom'
>): number {
  return Math.max(0, Math.min(clippedHeight, screenBottom - keptBottom));
}
