import {
  EDGE_SWIPE_WIDTH,
  shouldCommitSwipe,
} from '../src/features/adaptive-layout/edgeSwipe';

const WIDTH = 400;

test('returns once the page is dragged past about a third of the width', () => {
  expect(shouldCommitSwipe(WIDTH * 0.3, 0, WIDTH)).toBe(false);
  expect(shouldCommitSwipe(WIDTH * 0.4, 0, WIDTH)).toBe(true);
});

test('a quick rightward fling returns even when the drag is short', () => {
  expect(shouldCommitSwipe(EDGE_SWIPE_WIDTH, 1200, WIDTH)).toBe(true);
  // 刚起手的抖动不算甩动。
  expect(shouldCommitSwipe(4, 1200, WIDTH)).toBe(false);
});

test('dragging back to the edge or flinging left cancels', () => {
  expect(shouldCommitSwipe(0, 1200, WIDTH)).toBe(false);
  expect(shouldCommitSwipe(WIDTH * 0.5, -1200, WIDTH)).toBe(false);
  expect(shouldCommitSwipe(WIDTH * 0.5, -200, WIDTH)).toBe(true);
  expect(shouldCommitSwipe(WIDTH * 0.2, -1200, WIDTH)).toBe(false);
});
