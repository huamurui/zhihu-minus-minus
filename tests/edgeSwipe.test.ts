import {
  getDefaultSwipeBackMode,
  getSwipeActivation,
  shouldCommitSwipe,
} from '../src/features/adaptive-layout/edgeSwipe';

const WIDTH = 400;

test('pages with horizontal paging start with swipe back turned off', () => {
  expect(getDefaultSwipeBackMode('answer/[id]')).toBe('off');
  expect(getDefaultSwipeBackMode('user/[id]/index')).toBe('off');
  expect(getDefaultSwipeBackMode('question/[id]/index')).toBe('both');
  expect(getDefaultSwipeBackMode('article/[id]')).toBe('both');
});

describe('getSwipeActivation', () => {
  test('screens without paging go back in either direction after 10dp', () => {
    expect(getSwipeActivation(true)).toEqual({
      activeOffsetX: [-10, 10],
      failOffsetY: [-10, 10],
    });
  });

  test('paged screens claim rightward drags before the pager and leave leftward ones to it', () => {
    // 翻页控件约 8dp 开始拖动。
    expect(getSwipeActivation(false)).toEqual({
      activeOffsetX: 5,
      failOffsetX: -5,
      failOffsetY: [-10, 10],
    });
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
