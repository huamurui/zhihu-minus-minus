import {
  getPullIndicatorState,
  PULL_ARC,
  PULL_INDICATOR_SIZE,
} from '../src/utils/pullIndicator';

test('拖动距离决定填充比例，拉回时进度减少，超过阈值保持满环', () => {
  const pull = (distance: number) =>
    getPullIndicatorState(distance, 76, distance >= 76, 0);
  expect([0, 38, 76, 120, 19, 0].map((distance) => pull(distance).arc)).toEqual(
    [0, 0.5, 1, 1, 0.25, 0],
  );
  expect(pull(38).rotation).toBe(pull(76).rotation);
  expect(pull(0).opacity).toBe(0);
});

test('松手后回落时保持满环，刷新开始才过渡到旋转短弧', () => {
  const held = getPullIndicatorState(68, 76, true, 0);
  expect(held.arc).toBe(1);
  const loading = getPullIndicatorState(68, 76, true, 90, 0, 0, 1);
  expect(loading.arc).toBe(PULL_ARC);
  expect(loading.rotation).not.toBe(held.rotation);
});

test('the ring stays in the middle of the gap', () => {
  for (const distance of [40, 68, 128]) {
    // Room the page itself leaves under its header, and above its first row.
    for (const [above, below] of [
      [0, 0],
      [10, 0],
      [0, 24],
      [4, 8],
    ]) {
      const { translateY } = getPullIndicatorState(
        distance,
        76,
        false,
        0,
        above,
        below,
      );
      const middle = translateY + PULL_INDICATOR_SIZE / 2;
      expect(above + middle).toBe(distance + below - middle);
    }
  }
});
