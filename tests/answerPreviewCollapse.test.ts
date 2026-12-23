import type { FlashListRef } from '@shopify/flash-list';
import { act, renderHook } from '@testing-library/react-native';
import type { ZhihuReadingPreviewItem } from '../src/api/zhihu/nextRender';
import { useAnswerPreviewCollapse } from '../src/hooks/useAnswerPreviewCollapse';

type Layout = { x: number; y: number; width: number; height: number };

/** The list's top padding, which FlashList layouts exclude. */
const FIRST_ITEM_OFFSET = 108;
const HEADER = 116;
const BOTTOM_INSET = 20;
const VIEWPORT = 800;

function createList(layouts: Layout[], offset = { value: 0 }) {
  const data = layouts.map((_, index) => ({
    type: 'answer',
    id: String(index),
  }));
  const list = {
    props: { data },
    scrollToOffset: jest.fn(({ offset: next }: { offset: number }) => {
      offset.value = next;
    }),
    getLayout: jest.fn((index: number) => layouts[index]),
    getFirstItemOffset: jest.fn(() => FIRST_ITEM_OFFSET),
    getAbsoluteLastScrollOffset: jest.fn(() => offset.value),
    getWindowSize: jest.fn(() => ({ width: 400, height: VIEWPORT })),
  };
  return {
    list,
    ref: { current: list as unknown as FlashListRef<ZhihuReadingPreviewItem> },
    offset,
  };
}

const layout = (y: number, height: number): Layout => ({
  x: 0,
  y,
  width: 400,
  height,
});

const setup = (ref: ReturnType<typeof createList>['ref'], scope = 's') =>
  renderHook(
    (props: { scope: string }) =>
      useAnswerPreviewCollapse({
        listRef: ref,
        scope: props.scope,
        viewOffset: HEADER,
        bottomOffset: BOTTOM_INSET,
      }),
    { initialProps: { scope } },
  );

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

/** Where a card's edges are on screen. */
const onScreen = (card: Layout, offset: number) => {
  const top = card.y + FIRST_ITEM_OFFSET - offset;
  return { top, bottom: top + card.height };
};

test('collapsing from the middle of a long answer happens at once and leaves its end at the bottom of the screen', async () => {
  const layouts = [layout(0, 800), layout(800, 9000), layout(9800, 800)];
  const { list, ref, offset } = createList(layouts, { value: 5000 });
  const collapse = jest.fn();
  const { result } = await setup(ref);

  await act(async () => result.current.collapse('1', collapse));
  // No travel back through the text first.
  expect(collapse).toHaveBeenCalledTimes(1);
  expect(list.scrollToOffset).not.toHaveBeenCalled();

  layouts[1] = layout(800, 500);
  layouts[2] = layout(1300, 800);
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).toHaveBeenCalledTimes(1);
  expect(list.scrollToOffset).toHaveBeenCalledWith(
    expect.objectContaining({ animated: false }),
  );
  expect(onScreen(layouts[1], offset.value).bottom).toBe(
    VIEWPORT - BOTTOM_INSET,
  );
});

test('collapsing with the end of the answer on screen keeps that end where it is', async () => {
  const layouts = [layout(0, 800), layout(800, 9000), layout(9800, 800)];
  const { ref, offset } = createList(layouts, { value: 9308 });
  const before = onScreen(layouts[1], offset.value).bottom;
  expect(before).toBe(600);
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', jest.fn()));
  layouts[1] = layout(800, 400);
  layouts[2] = layout(1200, 800);
  await act(async () => result.current.onCommitLayout());
  expect(onScreen(layouts[1], offset.value).bottom).toBe(before);
});

test('never hides the start of the collapsed answer behind the header', async () => {
  const layouts = [layout(0, 800), layout(800, 9000), layout(9800, 800)];
  // Only the last lines are still visible, right under the header.
  const { ref, offset } = createList(layouts, { value: 9700 });
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', jest.fn()));
  layouts[1] = layout(800, 500);
  layouts[2] = layout(1300, 800);
  await act(async () => result.current.onCommitLayout());
  expect(onScreen(layouts[1], offset.value).top).toBe(HEADER);
});

test('does not move before the card has actually become shorter', async () => {
  const layouts = [layout(0, 800), layout(800, 9000)];
  const { list, ref } = createList(layouts, { value: 5000 });
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', jest.fn()));
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('collapses in place when the answer start is already on screen', async () => {
  const layouts = [layout(0, 800), layout(800, 3000)];
  const { list, ref } = createList(layouts, { value: 600 });
  const collapse = jest.fn();
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', collapse));
  expect(collapse).toHaveBeenCalledTimes(1);
  layouts[1] = layout(800, 500);
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('follows the answer if its position shifts during the collapse', async () => {
  const layouts = [layout(0, 800), layout(800, 9000)];
  const { ref, offset } = createList(layouts, { value: 5000 });
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', jest.fn()));
  layouts[1] = layout(800, 600);
  await act(async () => result.current.onCommitLayout());
  const bottom = onScreen(layouts[1], offset.value).bottom;
  // The card above is re-measured 40px shorter, this one 30px taller.
  layouts[0] = layout(0, 760);
  layouts[1] = layout(760, 630);
  await act(async () => result.current.onCommitLayout());
  expect(onScreen(layouts[1], offset.value).bottom).toBe(bottom);
});

test('a drag ends the re-anchoring', async () => {
  const layouts = [layout(0, 800), layout(800, 9000)];
  const { list, ref } = createList(layouts, { value: 5000 });
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', jest.fn()));
  layouts[1] = layout(800, 600);
  await act(async () => result.current.onCommitLayout());
  list.scrollToOffset.mockClear();

  result.current.cancel();
  layouts[0] = layout(0, 760);
  layouts[1] = layout(760, 600);
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('stops following once the collapse has settled', async () => {
  const layouts = [layout(0, 800), layout(800, 9000)];
  const { list, ref } = createList(layouts, { value: 5000 });
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', jest.fn()));
  layouts[1] = layout(800, 600);
  await act(async () => result.current.onCommitLayout());
  list.scrollToOffset.mockClear();
  await act(async () => jest.advanceTimersByTime(1000));
  layouts[0] = layout(0, 760);
  layouts[1] = layout(760, 600);
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('a scope change drops the anchor of the previous list', async () => {
  const layouts = [layout(0, 800), layout(800, 9000)];
  const { list, ref } = createList(layouts, { value: 5000 });
  const { result, rerender } = await setup(ref, 'a');
  await act(async () => result.current.collapse('1', jest.fn()));
  await rerender({ scope: 'b' });
  layouts[1] = layout(800, 600);
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('keeps the same answer in place after a prepend and a header resize', async () => {
  const layouts = [layout(0, 800), layout(800, 4000)];
  const { list, ref, offset } = createList(layouts, { value: 600 });
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', jest.fn()));
  // A selected answer is inserted above both cards while the header grows.
  list.props.data.unshift({ type: 'answer', id: 'inserted' });
  layouts.splice(0, 2, layout(0, 200), layout(200, 800), layout(1000, 600));
  list.getFirstItemOffset.mockReturnValue(FIRST_ITEM_OFFSET + 50);
  await act(async () => result.current.onCommitLayout());
  expect(offset.value).toBe(850);
  list.props.data.pop();
  list.scrollToOffset.mockClear();
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('uses the native scroll position when only the list header grows', async () => {
  const { list, ref, offset } = createList(
    [layout(0, 800), layout(800, 4000)],
    { value: 600 },
  );
  const { result } = await setup(ref);
  await act(async () => {
    result.current.onScroll(600);
    result.current.collapse('1', jest.fn());
  });
  // FlashList reports its stored relative offset plus the *new* header height.
  list.getFirstItemOffset.mockReturnValue(FIRST_ITEM_OFFSET + 50);
  list.getAbsoluteLastScrollOffset.mockReturnValue(650);
  await act(async () => result.current.onCommitLayout());
  expect(offset.value).toBe(650);
});
