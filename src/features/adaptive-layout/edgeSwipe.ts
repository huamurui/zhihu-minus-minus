/**
 * 页面的滑动返回模式。
 * both：任意位置向右或向左拖都能返回；
 * rightward：只有向右拖返回，向左拖留给页面翻到下一页；
 * off：不响应，左右滑动全部留给页面（如回答翻页、主页切 tab）。
 */
export type SwipeBackMode = 'both' | 'rightward' | 'off';

/** 带左右翻页的页面，默认不响应；页面在第一页时自己切到 rightward。 */
const PAGED_ROUTES = new Set([
  'answer/[id]',
  'user/[id]/index',
  'user/[id]/stream',
  'user/[id]/following',
]);

export function getDefaultSwipeBackMode(routeName: string): SwipeBackMode {
  return PAGED_ROUTES.has(routeName) ? 'off' : 'both';
}

/** 上一页在手势开始时向拖动反方向错开的比例，跟着手指逐渐归位。 */
export const PARALLAX = 0.3;
/** 松手时拖过这个比例，或者向右甩得够快，就返回。 */
const COMMIT_RATIO = 0.35;
const COMMIT_VELOCITY = 800;
const MIN_FLING_DISTANCE = 24;

/**
 * 认领手势的横向距离（dp）。
 * 安卓原生横向滚动（表格、代码块、公式、标签行）和竖向列表在 8dp 左右开始拖动并抢走触摸，
 * 返回手势在 10dp 才认领，所以优先级最低。
 */
const ACTIVATE_DISTANCE = 10;
/**
 * 带翻页的页面只认向右拖返回。翻页控件同样在 8dp 左右开始拖动，
 * 这时要抢在它前面认领，否则向右拖会被翻页吃掉。
 */
const PAGED_ACTIVATE_DISTANCE = 5;
const FAIL_LEFT_DISTANCE = 8;
const FAIL_VERTICAL_DISTANCE = 10;
/** 按住超过这个时间才开始拖，视为长按选字，不算返回。 */
const LONG_PRESS_MS = 400;
/** 手指移动超过这个距离才算开始拖动，用来区分长按。 */
export const MOVE_START_DISTANCE = 4;

/** right / left：按这个方向开始返回手势。 */
export type SwipeMoveDecision = 'right' | 'left' | 'fail' | 'wait';

/**
 * 根据手指从按下到现在的位移判断是否开始返回手势。
 * holdMs：按下后到手指开始明显移动所用的时间，还没移动时为 null。
 * allowLeft：向左拖是否也算返回；不允许时是带翻页的页面，向右拖要更早认领。
 */
export function classifySwipeMove(
  dx: number,
  dy: number,
  holdMs: number | null,
  allowLeft: boolean,
): SwipeMoveDecision {
  'worklet';
  const horizontal = Math.abs(dx);
  const vertical = Math.abs(dy);
  if (!allowLeft && dx < -FAIL_LEFT_DISTANCE) return 'fail';
  if (vertical > FAIL_VERTICAL_DISTANCE && vertical >= horizontal) {
    return 'fail';
  }
  const activateDistance = allowLeft
    ? ACTIVATE_DISTANCE
    : PAGED_ACTIVATE_DISTANCE;
  if (horizontal >= activateDistance && horizontal > vertical * 1.5) {
    if (holdMs !== null && holdMs > LONG_PRESS_MS) return 'fail';
    return dx > 0 ? 'right' : 'left';
  }
  return 'wait';
}

/**
 * 松手后是否返回上一页。参数按拖动方向归一化：沿拖动方向为正。
 */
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
