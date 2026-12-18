/**
 * 页面的滑动返回模式。full：任意位置向右拖都能返回；off：不响应，
 * 留给页面自己的左右滑动（如回答翻页、主页切 tab）。
 */
export type SwipeBackMode = 'full' | 'off';

/** 带左右翻页的页面，默认不响应；页面在第一页时自己切回 full。 */
const PAGED_ROUTES = new Set([
  'answer/[id]',
  'user/[id]/index',
  'user/[id]/stream',
  'user/[id]/following',
]);

export function getDefaultSwipeBackMode(routeName: string): SwipeBackMode {
  return PAGED_ROUTES.has(routeName) ? 'off' : 'full';
}

/** 上一页在手势开始时向左错开的比例，跟着手指逐渐归位。 */
export const PARALLAX = 0.3;
/** 松手时拖过这个比例，或者向右甩得够快，就返回。 */
const COMMIT_RATIO = 0.35;
const COMMIT_VELOCITY = 800;
const MIN_FLING_DISTANCE = 24;

/**
 * 认领手势的横向距离（dp）。
 * 安卓原生横向滚动（表格、代码块、公式、标签行）在 8dp 左右开始拖动并抢走触摸，
 * 竖向列表同理，所以返回手势的优先级最低；翻页控件要拖到 16dp 才开始翻，
 * 第一页向右拖时由返回手势先认领。
 */
const ACTIVATE_DISTANCE = 10;
const FAIL_LEFT_DISTANCE = 8;
const FAIL_VERTICAL_DISTANCE = 10;
/** 按住超过这个时间才开始拖，视为长按选字，不算返回。 */
const LONG_PRESS_MS = 400;
/** 手指移动超过这个距离才算开始拖动，用来区分长按。 */
export const MOVE_START_DISTANCE = 4;

export type SwipeMoveDecision = 'activate' | 'fail' | 'wait';

/**
 * 根据手指从按下到现在的位移判断是否开始返回手势。
 * holdMs：按下后到手指开始明显移动所用的时间，还没移动时为 null。
 */
export function classifySwipeMove(
  dx: number,
  dy: number,
  holdMs: number | null,
): SwipeMoveDecision {
  'worklet';
  const vertical = Math.abs(dy);
  if (dx < -FAIL_LEFT_DISTANCE) return 'fail';
  if (vertical > FAIL_VERTICAL_DISTANCE && vertical >= dx) return 'fail';
  if (dx >= ACTIVATE_DISTANCE && dx > vertical * 1.5) {
    return holdMs !== null && holdMs > LONG_PRESS_MS ? 'fail' : 'activate';
  }
  return 'wait';
}

/** 松手后是否返回上一页。 */
export function shouldCommitSwipe(
  translationX: number,
  velocityX: number,
  width: number,
) {
  'worklet';
  // 拖到一半又往回甩，视为取消。
  if (translationX <= 0 || velocityX < -COMMIT_VELOCITY) return false;
  return (
    translationX > width * COMMIT_RATIO ||
    (velocityX > COMMIT_VELOCITY && translationX > MIN_FLING_DISTANCE)
  );
}
