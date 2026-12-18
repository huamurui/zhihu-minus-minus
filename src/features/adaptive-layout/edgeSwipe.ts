/** 从屏幕左边缘多宽的范围内起手才算返回手势。 */
export const EDGE_SWIPE_WIDTH = 48;
/** 上一页在手势开始时向左错开的比例，跟着手指逐渐归位。 */
export const PARALLAX = 0.3;
/** 松手时拖过这个比例，或者向右甩得够快，就返回。 */
const COMMIT_RATIO = 0.35;
const COMMIT_VELOCITY = 800;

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
    (velocityX > COMMIT_VELOCITY && translationX > EDGE_SWIPE_WIDTH / 2)
  );
}
