import {
  createPagerSettlingWatchdog,
  isPageSelectionCurrent,
} from '../src/components/home/pagerSelection';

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

describe('createPagerSettlingWatchdog', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('settling 超时未 idle 时通知一次卡住', () => {
    const onStuck = jest.fn();
    const watchdog = createPagerSettlingWatchdog({ onStuck });
    watchdog.handleState('dragging');
    watchdog.handleState('settling');
    jest.advanceTimersByTime(999);
    expect(onStuck).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onStuck).toHaveBeenCalledTimes(1);
    // 同一 settling 阶段不重复通知
    jest.advanceTimersByTime(5000);
    expect(onStuck).toHaveBeenCalledTimes(1);
  });

  test('settling 及时 idle 不通知，下一次 settling 重新计时', () => {
    const onStuck = jest.fn();
    const watchdog = createPagerSettlingWatchdog({ onStuck });
    watchdog.handleState('settling');
    jest.advanceTimersByTime(300);
    watchdog.handleState('idle');
    jest.advanceTimersByTime(5000);
    expect(onStuck).not.toHaveBeenCalled();

    watchdog.handleState('settling');
    jest.advanceTimersByTime(1000);
    expect(onStuck).toHaveBeenCalledTimes(1);
  });

  test('dragging 不计时，用户慢拖不会被打断', () => {
    const onStuck = jest.fn();
    const watchdog = createPagerSettlingWatchdog({ onStuck });
    watchdog.handleState('dragging');
    jest.advanceTimersByTime(10000);
    expect(onStuck).not.toHaveBeenCalled();
  });

  test('失焦暂停计时，重新聚焦后仍卡住才通知', () => {
    const onStuck = jest.fn();
    const watchdog = createPagerSettlingWatchdog({ onStuck });
    watchdog.handleState('settling');
    watchdog.setActive(false);
    jest.advanceTimersByTime(10000);
    expect(onStuck).not.toHaveBeenCalled();

    watchdog.setActive(true);
    jest.advanceTimersByTime(999);
    expect(onStuck).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onStuck).toHaveBeenCalledTimes(1);
  });

  test('reset 清掉旧 settling，失焦回焦也不再触发', () => {
    const onStuck = jest.fn();
    const watchdog = createPagerSettlingWatchdog({ onStuck });
    watchdog.handleState('settling');
    watchdog.reset();
    watchdog.setActive(false);
    watchdog.setActive(true);
    jest.advanceTimersByTime(5000);
    expect(onStuck).not.toHaveBeenCalled();
  });

  test('dispose 后不再通知', () => {
    const onStuck = jest.fn();
    const watchdog = createPagerSettlingWatchdog({ onStuck });
    watchdog.handleState('settling');
    watchdog.dispose();
    jest.advanceTimersByTime(5000);
    expect(onStuck).not.toHaveBeenCalled();
  });
});
