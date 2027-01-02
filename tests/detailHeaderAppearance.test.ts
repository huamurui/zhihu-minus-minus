import { calculateDetailHeaderAppearance as appearance } from '../src/utils/detailHeaderAppearance';

test('moving down the content hides the compact header and reversing reveals it gradually', () => {
  expect(appearance(180, 0, 0, 80, 400, true)).toBe(0);
  const partial = appearance(170, 180, 0, 80, 400, true);
  expect(partial).toBeGreaterThan(0);
  expect(partial).toBeLessThan(1);
  expect(appearance(180, 170, partial, 80, 400, true)).toBe(0);
  expect(appearance(250, 350, 0, 80, 400, true)).toBe(1);
});
test('a bounce, relayout or shorter document must not look like a reverse scroll', () => {
  expect(appearance(160, 320, 0, 80, 160, true)).toBe(0);
  expect(appearance(160, 300, 0, 80, 400, false)).toBe(0);
  expect(appearance(120, 180, 1, 140, 400, true)).toBe(0);
  expect(appearance(0, 20, 1, 32, 80, true)).toBe(0);
  expect(appearance(100, 120, 0, 80, 120, true)).toBe(1);
});
