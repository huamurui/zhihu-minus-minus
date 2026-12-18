import { isPageSelectionCurrent } from '../src/components/home/pagerSelection';

describe('isPageSelectionCurrent', () => {
  test('setPage 在途时只认目标页', () => {
    expect(isPageSelectionCurrent(5, 5, 1)).toBe(true);
    expect(isPageSelectionCurrent(1, 5, 1)).toBe(false);
  });

  test('点首页后才迟到的上一次翻页事件被丢弃', () => {
    // 1→5 翻页的 onPageSelected 5 拖到又点首页（setPage 1）之后才到
    expect(isPageSelectionCurrent(5, 1, 4.2)).toBe(false);
  });

  test('手指滑动松手时，选中页与当前位置相邻', () => {
    expect(isPageSelectionCurrent(2, null, 1.6)).toBe(true);
    expect(isPageSelectionCurrent(0, null, 0.3)).toBe(true);
  });

  test('没有在途翻页命令时，离当前位置很远的事件是旧事件', () => {
    expect(isPageSelectionCurrent(1, null, 5)).toBe(false);
    expect(isPageSelectionCurrent(5, null, 1)).toBe(false);
  });
});
