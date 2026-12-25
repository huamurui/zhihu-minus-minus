/** 保留的正文至少要露出这么多才算「还看得见」：末尾 48 是渐隐，再加两行。 */
const MIN_KEPT_VISIBLE = 104;
/** 末尾的「收起」那一行至少露出这么多，才算末尾在屏幕里。 */
const MIN_END_VISIBLE = 24;

export interface CollapseGeometry {
  /** 卡片顶边在屏幕上的位置。 */
  top: number;
  /** 卡片现在的高度。 */
  height: number;
  /** 收起后保留的正文到哪里为止，从卡片顶边算。 */
  keptBottom: number;
  /** 收起后会变矮多少；0 表示还不知道。 */
  clippedHeight: number;
  /** 没被挡住的范围：标题栏下沿到系统导航条上沿。 */
  viewTop: number;
  viewBottom: number;
  /** 屏幕底边；内容从这里升上来，所以要算到系统导航条下面。 */
  screenBottom: number;
  /** 现在的滚动位置，以及能滚到的最大位置。 */
  offset: number;
  maxOffset: number;
}

export interface CollapsePlan {
  /** 谁不动：保留的正文、末尾和下一篇，或者都看不见而把开头放到顶部。 */
  anchor: 'kept' | 'end' | 'top';
  /** 滚动位置要改多少。 */
  shift: number;
  /** 下面的内容要往上升多少；末尾不动时为 0。 */
  slide: number;
}

/**
 * 收起一条回答后停在哪。
 *
 * 点之前看得见、点之后还在的内容不动：先看保留的正文，再看末尾；都看不见才把开头
 * 放到标题栏下沿。落点先按列表的头和尾截好，避免到了以后再弹回来。
 */
export function planCollapse({
  top,
  height,
  keptBottom,
  clippedHeight,
  viewTop,
  viewBottom,
  screenBottom,
  offset,
  maxOffset,
}: CollapseGeometry): CollapsePlan {
  const keptVisible = clippedHeight
    ? top + keptBottom - viewTop >= MIN_KEPT_VISIBLE
    : top >= viewTop - 1;
  const endVisible =
    clippedHeight > 0 &&
    top + keptBottom + clippedHeight <= viewBottom - MIN_END_VISIBLE &&
    top + height > viewTop;
  const anchor = keptVisible ? 'kept' : endVisible ? 'end' : 'top';
  const wanted =
    anchor === 'kept' ? 0 : anchor === 'end' ? -clippedHeight : top - viewTop;
  const target = Math.max(
    0,
    Math.min(offset + wanted, Math.max(0, maxOffset - clippedHeight)),
  );
  const shift = target - offset;
  // 保留的正文不动时按原来的位置算；换到开头时按换好以后的位置算。
  const keptEdge = top + keptBottom - (anchor === 'top' ? shift : 0);
  return {
    anchor,
    shift,
    slide:
      anchor === 'end'
        ? 0
        : Math.max(0, Math.min(clippedHeight, screenBottom - keptEdge)),
  };
}
