import {
  classifySwipeMove,
  getDefaultSwipeBackMode,
  shouldCommitSwipe,
} from '../src/features/adaptive-layout/edgeSwipe';

const WIDTH = 400;

test('pages with horizontal paging start with swipe back turned off', () => {
  expect(getDefaultSwipeBackMode('answer/[id]')).toBe('off');
  expect(getDefaultSwipeBackMode('user/[id]/index')).toBe('off');
  expect(getDefaultSwipeBackMode('question/[id]/index')).toBe('both');
  expect(getDefaultSwipeBackMode('article/[id]')).toBe('both');
});

describe('classifySwipeMove', () => {
  test('waits until the finger has clearly moved sideways', () => {
    expect(classifySwipeMove(0, 0, null, true)).toBe('wait');
    expect(classifySwipeMove(6, 1, 20, true)).toBe('wait');
    expect(classifySwipeMove(-6, 1, 20, true)).toBe('wait');
  });

  test('activates on a quick, mostly horizontal drag in either direction', () => {
    expect(classifySwipeMove(12, 2, 30, true)).toBe('right');
    expect(classifySwipeMove(20, 10, 30, true)).toBe('right');
    expect(classifySwipeMove(-12, 2, 30, true)).toBe('left');
  });

  test('leaves leftward swipes to paged screens that only allow rightward back', () => {
    expect(classifySwipeMove(-10, 0, 30, false)).toBe('fail');
    expect(classifySwipeMove(12, 0, 30, false)).toBe('right');
  });

  test('claims a rightward drag before the pager does on paged screens', () => {
    // 翻页控件约 8dp 开始拖动。
    expect(classifySwipeMove(6, 1, 30, false)).toBe('right');
    expect(classifySwipeMove(6, 1, 30, true)).toBe('wait');
  });

  test('gives way to vertical scrolling', () => {
    expect(classifySwipeMove(4, 14, 30, true)).toBe('fail');
    expect(classifySwipeMove(12, 12, 30, true)).toBe('fail');
    expect(classifySwipeMove(-12, 12, 30, true)).toBe('fail');
  });

  test('a drag that starts after a long press is text selection, not back', () => {
    expect(classifySwipeMove(14, 0, 600, true)).toBe('fail');
    expect(classifySwipeMove(-14, 0, 600, true)).toBe('fail');
  });
});

describe('shouldCommitSwipe', () => {
  test('returns once the page is dragged past about a third of the width', () => {
    expect(shouldCommitSwipe(WIDTH * 0.3, 0, WIDTH)).toBe(false);
    expect(shouldCommitSwipe(WIDTH * 0.4, 0, WIDTH)).toBe(true);
  });

  test('a quick rightward fling returns even when the drag is short', () => {
    expect(shouldCommitSwipe(40, 1200, WIDTH)).toBe(true);
    // 刚起手的抖动不算甩动。
    expect(shouldCommitSwipe(10, 1200, WIDTH)).toBe(false);
  });

  test('dragging back to the edge or flinging left cancels', () => {
    expect(shouldCommitSwipe(0, 1200, WIDTH)).toBe(false);
    expect(shouldCommitSwipe(WIDTH * 0.5, -1200, WIDTH)).toBe(false);
    expect(shouldCommitSwipe(WIDTH * 0.5, -200, WIDTH)).toBe(true);
  });
});
