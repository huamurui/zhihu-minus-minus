import {
  getBottomSlot,
  getBottomSlotActiveness,
  getBottomSlotPosition,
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
