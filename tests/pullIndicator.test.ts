import {
  getPullIndicatorState,
  PULL_ARC,
  PULL_INDICATOR_SIZE,
} from '../src/utils/pullIndicator';

test('the arc grows with the finger up to the loading length', () => {
  expect(getPullIndicatorState(0, 76, false, 0)).toMatchObject({
    arc: 0,
    opacity: 0,
  });
  expect(getPullIndicatorState(38, 76, false, 0).arc).toBeCloseTo(PULL_ARC / 2);
  expect(getPullIndicatorState(120, 76, false, 0)).toMatchObject({
    arc: PULL_ARC,
    opacity: 1,
    scale: 1,
  });
});

test('letting go past the threshold changes neither the arc nor the angle', () => {
  const held = getPullIndicatorState(100, 76, false, 0);
  expect(getPullIndicatorState(100, 76, true, 0)).toEqual(held);
  // The list settles short of the threshold.
  const settled = getPullIndicatorState(68, 76, true, 0);
  expect(settled.arc).toBe(held.arc);
  expect(settled.rotation).toBe(held.rotation);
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
