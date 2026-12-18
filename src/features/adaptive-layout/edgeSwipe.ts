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
const FAIL_VERTICAL_DISTANCE = 10;

/**
 * 手势库原生判定用的阈值。必须交给原生判定：在 JS/worklet 里判断再手动激活会慢一拍，
 * 翻页控件在同一下滑动里先开始拖动，结果时而返回、时而翻页。
 * allowLeft 为 false 的是带翻页的页面：只认向右，向左立即放弃给翻页。
 */
export function getSwipeActivation(allowLeft: boolean): {
  activeOffsetX: number | [number, number];
  failOffsetX?: number;
  failOffsetY: [number, number];
} {
  return allowLeft
    ? {
        activeOffsetX: [-ACTIVATE_DISTANCE, ACTIVATE_DISTANCE],
        failOffsetY: [-FAIL_VERTICAL_DISTANCE, FAIL_VERTICAL_DISTANCE],
      }
    : {
        activeOffsetX: PAGED_ACTIVATE_DISTANCE,
        failOffsetX: -PAGED_ACTIVATE_DISTANCE,
        failOffsetY: [-FAIL_VERTICAL_DISTANCE, FAIL_VERTICAL_DISTANCE],
      };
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
