import { getTopBarInsets } from '../src/components/home/topBarInsets';

jest.mock('../modules/layout-region', () => ({}));

const phone = { top: 62, right: 0, bottom: 34, left: 0 };

test('keeps the safe area until a top bar region is reported', () => {
  expect(getTopBarInsets(phone, null)).toBe(phone);
});

test('leaves an ordinary iPhone unchanged when the bar starts at the safe area', () => {
  expect(getTopBarInsets(phone, { top: 62, left: 18, right: 18 })).toEqual(
    phone,
  );
});

test('moves the row beside status items that occupy one top corner', () => {
  const innerDisplay = { top: 82, right: 0, bottom: 83, left: 0 };
  expect(
    getTopBarInsets(innerDisplay, { top: 24, left: 16, right: 144 }),
  ).toEqual({ top: 24, right: 128, bottom: 83, left: 0 });
});

test('only lowers the row when the bar starts below the safe area', () => {
  const outerDisplay = { top: 0, right: 84, bottom: 34, left: 0 };
  expect(
    getTopBarInsets(outerDisplay, { top: 24, left: 2, right: 84 }),
  ).toEqual({ top: 24, right: 84, bottom: 34, left: 0 });
});
