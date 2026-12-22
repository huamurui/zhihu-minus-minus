import { getTabRevealOffset } from '../src/utils/tabScroll';

const bar = { viewport: 360, content: 700, peek: 24 };

describe('getTabRevealOffset', () => {
  test('stays put while the tab is already fully visible', () => {
    expect(
      getTabRevealOffset({ ...bar, offset: 0, start: 132, end: 228 }),
    ).toBe(0);
    expect(
      getTabRevealOffset({ ...bar, offset: 0, start: 228, end: 324 }),
    ).toBe(0);
    expect(
      getTabRevealOffset({ ...bar, offset: 100, start: 228, end: 324 }),
    ).toBe(100);
    // 刚好贴着右边缘也算完整显示
    expect(
      getTabRevealOffset({ ...bar, offset: 0, start: 264, end: 360 }),
    ).toBe(0);
  });

  test('moves only far enough to show a clipped tab and a slice of its neighbour', () => {
    expect(
      getTabRevealOffset({ ...bar, offset: 0, start: 324, end: 408 }),
    ).toBe(72);
    expect(
      getTabRevealOffset({ ...bar, offset: 200, start: 132, end: 228 }),
    ).toBe(108);
  });

  test('never scrolls past either end', () => {
    expect(
      getTabRevealOffset({ ...bar, offset: 200, start: 616, end: 700 }),
    ).toBe(340);
    expect(getTabRevealOffset({ ...bar, offset: 80, start: 0, end: 60 })).toBe(
      0,
    );
    expect(
      getTabRevealOffset({
        ...bar,
        content: 300,
        offset: 40,
        start: 0,
        end: 60,
      }),
    ).toBe(0);
  });

  test('shows the start of a tab wider than the bar', () => {
    expect(
      getTabRevealOffset({ ...bar, offset: 0, start: 100, end: 500 }),
    ).toBe(100);
  });

  test('ignores a bar that has not been measured yet', () => {
    expect(
      getTabRevealOffset({
        ...bar,
        viewport: 0,
        offset: 0,
        start: 324,
        end: 408,
      }),
    ).toBe(0);
  });
});
