import {
  getBottomSlot,
  getBottomSlotActiveness,
  getBottomSlotPosition,
  isPassingBottomSlot,
} from '../src/components/home/bottomIndicator';

const tabs = ['following', 'recommend', 'hot', 'daily', 'publish', 'profile'];

test('every home section shares the first button, then publish and profile follow', () => {
  expect(tabs.map((_, page) => getBottomSlot(tabs, page))).toEqual([
    0, 0, 0, 0, 1, 2,
  ]);
  expect(getBottomSlot(['recommend', 'profile'], 1)).toBe(1);
  expect(getBottomSlot(['publish', 'profile'], 1)).toBe(1);
});

test('the slot position follows the pager between pages and clamps at the ends', () => {
  expect(getBottomSlotPosition(tabs, 1.5)).toBe(0);
  expect(getBottomSlotPosition(tabs, 3.25)).toBeCloseTo(0.25);
  expect(getBottomSlotPosition(tabs, 4.5)).toBeCloseTo(1.5);
  expect(getBottomSlotPosition(tabs, 5)).toBe(2);
  expect(getBottomSlotPosition(tabs, 7)).toBe(2);
  expect(getBottomSlotPosition(tabs, -1)).toBe(0);
  expect(getBottomSlotPosition([], 0)).toBe(0);
});

test('a button is fully active under the capsule and fades out within one button width', () => {
  expect(getBottomSlotActiveness(2, 2)).toBe(1);
  expect(getBottomSlotActiveness(1.75, 2)).toBeCloseTo(0.75);
  expect(getBottomSlotActiveness(1.75, 1)).toBeCloseTo(0.25);
  expect(getBottomSlotActiveness(0, 2)).toBe(0);
});

describe('路过「发布」', () => {
  test('首页和「我的」之间直接跳转算路过，停在「发布」不算', () => {
    expect(isPassingBottomSlot(0, 2, 1)).toBe(true);
    expect(isPassingBottomSlot(2, 0, 1)).toBe(true);
    expect(isPassingBottomSlot(0, 1, 1)).toBe(false);
    expect(isPassingBottomSlot(1, 2, 1)).toBe(false);
    expect(isPassingBottomSlot(1, 0, 1)).toBe(false);
  });

  test('半路改去别的按钮时按当时的位置判断', () => {
    expect(isPassingBottomSlot(0.4, 2, 1)).toBe(true);
    expect(isPassingBottomSlot(1.4, 2, 1)).toBe(false);
    expect(isPassingBottomSlot(1.4, 0, 1)).toBe(true);
  });

  test('路过时按钮不亮，停下来才亮', () => {
    expect(getBottomSlotActiveness(1, 1, 1)).toBe(0);
    expect(getBottomSlotActiveness(0.6, 1, 1)).toBe(0);
    expect(getBottomSlotActiveness(1, 1, 0)).toBe(1);
    expect(getBottomSlotActiveness(1, 1)).toBe(1);
  });
});
