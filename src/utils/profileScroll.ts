function nonNegativeFinite(value: number) {
  'worklet';
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export const PROFILE_COVER_SCROLL_DISTANCE = 112;
/** A tall header still leaves room for one line of text and a button. */
const MIN_PROFILE_EMPTY_HEIGHT = 200;

/** Keep the same cover crop at toolbar height, then fade in its blurred image. */
export function getProfileCoverState(offset: number) {
  'worklet';
  const scroll = nonNegativeFinite(offset);
  return {
    translateY:
      scroll === 0 ? 0 : -Math.min(scroll, PROFILE_COVER_SCROLL_DISTANCE),
    blurOpacity: Math.min(
      1,
      Math.max(0, scroll - PROFILE_COVER_SCROLL_DISTANCE) / 48,
    ),
  };
}

/**
 * Share the visible header position between tabs. A partially expanded header
 * must move both ways; once collapsed, each tab keeps its deeper reading offset.
 */
export function getProfileSyncedOffset(
  sourceOffset: number,
  targetOffset: number,
  collapseDistance: number,
) {
  'worklet';
  const source = nonNegativeFinite(sourceOffset);
  const target = nonNegativeFinite(targetOffset);
  const distance = nonNegativeFinite(collapseDistance);
  return source < distance ? source : Math.max(target, distance);
}

/**
 * 刚开始翻页的那一帧，先记下其他标签要对齐到的位置，头部才不会朝还没对齐的邻页
 * 偏一下再弹回来。列表由 JS 滚过去，比界面线程上的翻页进度晚一帧。
 */
export function syncOffsetsAsPageLeaves(
  offsets: number[],
  previousProgress: number,
  pagerProgress: number,
  collapseDistance: number,
): number[] {
  'worklet';
  if (
    previousProgress === pagerProgress ||
    !Number.isInteger(previousProgress) ||
    offsets[previousProgress] === undefined
  )
    return offsets;
  const source = offsets[previousProgress];
  return offsets.map((offset, index) =>
    index === previousProgress
      ? offset
      : getProfileSyncedOffset(source, offset, collapseDistance),
  );
}

/** Interpolate visible header positions, rather than the lists' reading offsets. */
export function getProfileHeaderOffset(
  offsets: readonly number[],
  pagerProgress: number,
  collapseDistance: number,
) {
  'worklet';
  if (offsets.length === 0) return 0;
  const distance = nonNegativeFinite(collapseDistance);
  const progress = Math.min(
    offsets.length - 1,
    nonNegativeFinite(pagerProgress),
  );
  const leftIndex = Math.floor(progress);
  const rightIndex = Math.ceil(progress);
  const fraction = progress - leftIndex;
  const leftOffset = Math.min(distance, nonNegativeFinite(offsets[leftIndex]));
  const rightOffset = Math.min(
    distance,
    nonNegativeFinite(offsets[rightIndex]),
  );
  return leftOffset + (rightOffset - leftOffset) * fraction;
}

/** Give an empty or short page enough real scroll range to collapse its header. */
export function getProfileMinContentHeight(
  viewportHeight: number,
  collapseDistance: number,
) {
  'worklet';
  return (
    nonNegativeFinite(viewportHeight) + nonNegativeFinite(collapseDistance)
  );
}

/**
 * Share of the collapse over which the toolbar avatar and name fade in. Before
 * it only the cover moves, so the header may rest anywhere.
 */
export const PROFILE_COMPACT_FADE = { start: 0.35, end: 0.7 } as const;

export interface ProfileScrollDirection {
  down: boolean;
  /** Farthest offset reached in this direction. */
  edge: number;
}

/** Shorter reversals are a finger lifting, not a change of direction. */
const TURN_DISTANCE = 8;

/** Follow which way a list last moved, returning the same object if unchanged. */
export function trackProfileScrollDirection(
  previous: ProfileScrollDirection,
  offset: number,
): ProfileScrollDirection {
  'worklet';
  const ahead = previous.down ? offset - previous.edge : previous.edge - offset;
  if (ahead > 0) return { down: previous.down, edge: offset };
  if (ahead < -TURN_DISTANCE) return { down: !previous.down, edge: offset };
  return previous;
}

/**
 * 走得不到这么远就回原处。左右滑时手指总会往上下偏一点，按方向收放会让头部
 * 突然收起或弹出一大截。
 */
const SETTLE_NUDGE = 0.2;

/**
 * Where a list that came to rest should settle so the toolbar name is not left
 * half faded and the stats row not cut, or null when it can stay. It follows
 * the reader's direction once the finger has gone far enough. Native snap
 * offsets cannot do this: on Android a fling from the top would stop dead once
 * the header had collapsed.
 */
export function getProfileHeaderSettleOffset(
  offset: number,
  collapseDistance: number,
  movedDown: boolean,
) {
  'worklet';
  const distance = nonNegativeFinite(collapseDistance);
  const fadeStart = distance * PROFILE_COMPACT_FADE.start;
  const current = nonNegativeFinite(offset);
  if (current < fadeStart + 1 || current > distance - 1) return null;
  const nudge = (distance - fadeStart) * SETTLE_NUDGE;
  if (movedDown) return current - fadeStart < nudge ? fadeStart : distance;
  return distance - current < nudge ? distance : fadeStart;
}

/** Height left below the expanded header, where empty and loading states sit. */
export function getProfileEmptyHeight(
  viewportHeight: number,
  headerHeight: number,
  bottomInset: number,
) {
  return Math.max(
    MIN_PROFILE_EMPTY_HEIGHT,
    nonNegativeFinite(viewportHeight) -
      nonNegativeFinite(headerHeight) -
      nonNegativeFinite(bottomInset),
  );
}

/**
 * Collapsing the header frees space only at the bottom of the visible area, so
 * a centered state moves down by half of what the header gave up. The first
 * `overflow` of it only brings back the part of the state that did not fit.
 */
export function getProfileEmptyShift(
  offset: number,
  collapseDistance: number,
  overflow = 0,
) {
  'worklet';
  const collapsed = Math.min(
    nonNegativeFinite(offset),
    nonNegativeFinite(collapseDistance),
  );
  return Math.max(0, collapsed - nonNegativeFinite(overflow)) / 2;
}

/**
 * Keep the expansion ratio while the header is visible, or the distance into
 * list content once it is collapsed. This covers rotation and text scaling.
 */
export function getProfileResizedOffset(
  offset: number,
  oldCollapse: number,
  newCollapse: number,
) {
  'worklet';
  const current = nonNegativeFinite(offset);
  const previousDistance = nonNegativeFinite(oldCollapse);
  const nextDistance = nonNegativeFinite(newCollapse);
  if (current === 0) return 0;
  if (current >= previousDistance) {
    return nextDistance + current - previousDistance;
  }
  return (current / previousDistance) * nextDistance;
}
