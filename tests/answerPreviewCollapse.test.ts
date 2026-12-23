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

/** The list reports the jump, then the frame that applies the collapse runs. */
const land = (
  result: { current: ReturnType<typeof useAnswerPreviewCollapse> },
  offset: { value: number },
) =>
  act(async () => {
    result.current.onScroll(offset.value);
    jest.advanceTimersByTime(20);
  });

test('collapsing from the middle of a long answer moves once, before it gets shorter, and ends at the bottom of the screen', async () => {
  const layouts = [layout(0, 800), layout(800, 9000), layout(9800, 800)];
  const { list, ref, offset } = createList(layouts, { value: 5000 });
  const collapse = jest.fn();
  const { result } = await setup(ref);

  // 500 is left once 8500 of the text is folded away.
  await act(async () => result.current.collapse('1', collapse, 8500));
  // Shrinking first would show a blank screen: the cards above are not drawn.
  expect(collapse).not.toHaveBeenCalled();
  expect(list.scrollToOffset).toHaveBeenCalledTimes(1);
  expect(list.scrollToOffset).toHaveBeenCalledWith(
    expect.objectContaining({ animated: false }),
  );
  const { top } = onScreen(layouts[1], offset.value);
  await land(result, offset);
  expect(collapse).toHaveBeenCalledTimes(1);

  layouts[1] = layout(800, 500);
  layouts[2] = layout(1300, 800);
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).toHaveBeenCalledTimes(1);
  expect(onScreen(layouts[1], offset.value)).toEqual({
    top,
    bottom: VIEWPORT - BOTTOM_INSET,
  });
});

test('collapsing with the end of the answer on screen keeps that end where it is', async () => {
  const layouts = [layout(0, 800), layout(800, 9000), layout(9800, 800)];
  const { ref, offset } = createList(layouts, { value: 9308 });
  const before = onScreen(layouts[1], offset.value).bottom;
  expect(before).toBe(600);
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', jest.fn(), 8600));
  await land(result, offset);
  layouts[1] = layout(800, 400);
  await act(async () => result.current.onCommitLayout());
  expect(onScreen(layouts[1], offset.value).bottom).toBe(before);
});

test.each([
  ['only the last lines are visible under the header', 9700, 8500],
  ['the collapsed height is not known yet', 5000, undefined],
])(
  'puts the start of the answer right below the header when %s',
  async (_name, value, clipped) => {
    const layouts = [layout(0, 800), layout(800, 9000), layout(9800, 800)];
    const { ref, offset } = createList(layouts, { value });
    const { result } = await setup(ref);
    await act(async () => result.current.collapse('1', jest.fn(), clipped));
    expect(onScreen(layouts[1], offset.value).top).toBe(HEADER);
  },
);

test('collapses even if the list never reports the jump', async () => {
  const { ref } = createList([layout(0, 800), layout(800, 9000)], {
    value: 5000,
  });
  const collapse = jest.fn();
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', collapse, 8500));
  await act(async () => jest.advanceTimersByTime(300));
  expect(collapse).toHaveBeenCalledTimes(1);
});

test('a drag right after the jump still finishes the collapse, then leaves the position to the reader', async () => {
  const layouts = [layout(0, 800), layout(800, 9000)];
  const { list, ref } = createList(layouts, { value: 5000 });
  const collapse = jest.fn();
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', collapse, 8500));
  await act(async () => result.current.release());
  expect(collapse).toHaveBeenCalledTimes(1);
  await act(async () => jest.advanceTimersByTime(300));
  expect(collapse).toHaveBeenCalledTimes(1);

  list.scrollToOffset.mockClear();
  layouts[0] = layout(0, 760);
  layouts[1] = layout(760, 500);
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('cancelling before the jump lands drops the collapse', async () => {
  const { ref } = createList([layout(0, 800), layout(800, 9000)], {
    value: 5000,
  });
  const collapse = jest.fn();
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', collapse, 8500));
  await act(async () => result.current.cancel());
  await act(async () => jest.advanceTimersByTime(300));
  expect(collapse).not.toHaveBeenCalled();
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
  await act(async () => result.current.collapse('1', jest.fn(), 8500));
  await land(result, offset);
  const { top } = onScreen(layouts[1], offset.value);
  // The card above is drawn again and turns out 40px shorter.
  layouts[0] = layout(0, 760);
  layouts[1] = layout(760, 500);
  await act(async () => result.current.onCommitLayout());
  expect(onScreen(layouts[1], offset.value).top).toBe(top);
});

test('stops following once the collapse has settled', async () => {
  const layouts = [layout(0, 800), layout(800, 9000)];
  const { list, ref, offset } = createList(layouts, { value: 5000 });
  const { result } = await setup(ref);
  await act(async () => result.current.collapse('1', jest.fn(), 8500));
  await land(result, offset);
  list.scrollToOffset.mockClear();
  await act(async () => jest.advanceTimersByTime(1000));
  layouts[0] = layout(0, 760);
  layouts[1] = layout(760, 500);
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('a scope change drops a collapse of the previous list', async () => {
  const layouts = [layout(0, 800), layout(800, 9000)];
  const { ref } = createList(layouts, { value: 5000 });
  const collapse = jest.fn();
  const { result, rerender } = await setup(ref, 'a');
  await act(async () => result.current.collapse('1', collapse, 8500));
  await rerender({ scope: 'b' });
  await act(async () => jest.advanceTimersByTime(300));
  expect(collapse).not.toHaveBeenCalled();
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
