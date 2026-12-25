import type { FlashListRef } from '@shopify/flash-list';
import { act, renderHook } from '@testing-library/react-native';
import type { ZhihuReadingPreviewItem } from '../src/api/zhihu/nextRender';
import {
  type AnswerPreviewMotion,
  useAnswerPreviewCollapse,
} from '../src/hooks/useAnswerPreviewCollapse';

type Layout = { x: number; y: number; width: number; height: number };

/** The list's top padding, which FlashList layouts exclude. */
const FIRST_ITEM_OFFSET = 108;
const HEADER = 116;
const BOTTOM_INSET = 20;
const VIEWPORT = 800;
/** A collapsed card is 500 tall; its text ends at 380. */
const KEPT = 380;

const layout = (y: number, height: number): Layout => ({
  x: 0,
  y,
  width: 400,
  height,
});

/** Where a card's edges are on screen. */
const onScreen = (card: Layout, offset: number) => {
  const top = card.y + FIRST_ITEM_OFFSET - offset;
  return { top, bottom: top + card.height };
};

async function setup(layouts: Layout[], start: number, animated = true) {
  const offset = { value: start };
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
  // The shift lands in the same frame as the new height.
  const shiftBy = jest.fn((delta: number) => {
    offset.value += delta;
    return true;
  });
  // FlashList's own way to follow a row; it lands with the new layout.
  const nudgeBy = jest.fn((delta: number) => {
    offset.value += delta;
    return true;
  });
  const motion = {
    animated,
    slide: jest.fn(),
    veil: jest.fn(),
    stop: jest.fn(),
  } satisfies AnswerPreviewMotion;
  const ref = {
    current: list as unknown as FlashListRef<ZhihuReadingPreviewItem>,
  };
  const { result, rerender } = await renderHook(
    (props: { scope: string }) =>
      useAnswerPreviewCollapse({
        listRef: ref,
        scope: props.scope,
        viewOffset: HEADER,
        bottomOffset: BOTTOM_INSET,
        shiftBy,
        nudgeBy,
        getViewport: () => {
          const last = layouts[layouts.length - 1];
          return {
            offset: offset.value,
            maxOffset: FIRST_ITEM_OFFSET + last.y + last.height - VIEWPORT,
            height: VIEWPORT,
          };
        },
        motion,
      }),
    { initialProps: { scope: 's' } },
  );
  await act(async () => result.current.onScroll(start));
  return { list, offset, shiftBy, nudgeBy, motion, result, rerender };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

const three = () => [layout(0, 800), layout(800, 9000), layout(9800, 4000)];
const metrics = { clippedHeight: 8500, keptBottom: KEPT };

test('text that stays and is still on screen does not move; what follows rises once', async () => {
  // The author row is above the header, 280 - 116 of the kept text is not.
  const { offset, shiftBy, motion, result } = await setup(three(), 1008);
  const apply = jest.fn();
  await act(async () => result.current.collapse('1', apply, metrics));
  expect(apply).toHaveBeenCalledTimes(1);
  expect(offset.value).toBe(1008);
  expect(shiftBy).not.toHaveBeenCalled();
  expect(motion.veil).not.toHaveBeenCalled();
  expect(motion.slide).toHaveBeenCalledWith({
    id: '1',
    index: 1,
    from: VIEWPORT - (onScreen(three()[1], 1008).top + KEPT),
    to: 0,
  });
});

test('at the end of the answer the actions and the next answer never move', async () => {
  const layouts = three();
  const { offset, motion, result, list } = await setup(layouts, 9308);
  const before = onScreen(layouts[1], offset.value).bottom;
  expect(before).toBe(600);
  const apply = jest.fn();
  await act(async () => result.current.collapse('1', apply, metrics));
  expect(apply).toHaveBeenCalledTimes(1);
  layouts[1] = layout(800, 500);
  layouts[2] = layout(1300, 4000);
  await act(async () => result.current.onCommitLayout());
  expect(onScreen(layouts[1], offset.value).bottom).toBe(before);
  // A scroll command could land a frame apart from the new height.
  expect(list.scrollToOffset).not.toHaveBeenCalled();
  expect(motion.slide).not.toHaveBeenCalled();
  // Only the text above the actions is different, so only that part softens.
  expect(motion.veil).toHaveBeenCalledWith(600 - (500 - KEPT));
});

test('from the middle of the answer its start is at the top at once and what follows rises', async () => {
  const layouts = three();
  const { offset, motion, result } = await setup(layouts, 5000);
  const apply = jest.fn();
  await act(async () => result.current.collapse('1', apply, metrics));
  expect(apply).toHaveBeenCalledTimes(1);
  expect(onScreen(layouts[1], offset.value).top).toBe(HEADER);
  expect(motion.veil).not.toHaveBeenCalled();
  expect(motion.slide).toHaveBeenCalledWith({
    id: '1',
    index: 1,
    from: VIEWPORT - (HEADER + KEPT),
    to: 0,
  });
});

test('an answer closed right after it was opened, without any scrolling, does not move', async () => {
  // Opening it makes the list longer but moves nothing, so no scroll event says so.
  const layouts = [layout(0, 800), layout(800, 500), layout(1300, 1000)];
  const { offset, shiftBy, result } = await setup(layouts, 1008);
  await act(async () =>
    result.current.expand(
      '1',
      () => {
        layouts[1] = layout(800, 9000);
        layouts[2] = layout(9800, 1000);
      },
      metrics,
    ),
  );
  await act(async () => result.current.collapse('1', jest.fn(), metrics));
  expect(shiftBy).not.toHaveBeenCalled();
  expect(offset.value).toBe(1008);
});

test('the last answer settles at the new end of the list in one step', async () => {
  const layouts = [layout(0, 800), layout(800, 9000)];
  const { offset, shiftBy, motion, result } = await setup(layouts, 1008);
  await act(async () => result.current.collapse('1', jest.fn(), metrics));
  // The list is 1408 tall afterwards, so it can only scroll to 608.
  expect(offset.value).toBe(FIRST_ITEM_OFFSET + 1300 - VIEWPORT);
  expect(shiftBy).toHaveBeenCalledTimes(1);
  // The whole list glides that far too, instead of jumping there.
  expect(motion.slide).toHaveBeenCalledWith(
    expect.objectContaining({ list: offset.value - 1008 }),
  );
});

test('a list that is still coasting stops first and closes from where it stopped', async () => {
  const { list, offset, result } = await setup(three(), 5000);
  const apply = jest.fn();
  await act(async () => result.current.onMomentum(true));
  await act(async () => result.current.collapse('1', apply, metrics));
  expect(list.scrollToOffset).toHaveBeenCalledWith({
    offset: 5000,
    animated: false,
  });
  // The stop reaches the list only once this work is over: closing in the same
  // go would leave it coasting for as long as that takes.
  expect(apply).not.toHaveBeenCalled();
  offset.value = 5040;
  await act(async () => result.current.onScroll(5040));
  await act(async () => jest.advanceTimersByTime(20));
  expect(apply).toHaveBeenCalledTimes(1);
  expect(onScreen(three()[1], offset.value).top).toBe(HEADER);
});

test('a collapse waiting for the list to stop is dropped with everything else', async () => {
  const { result } = await setup(three(), 5000);
  const apply = jest.fn();
  await act(async () => result.current.onMomentum(true));
  await act(async () => result.current.collapse('1', apply, metrics));
  await act(async () => result.current.cancel());
  await act(async () => jest.advanceTimersByTime(100));
  expect(apply).not.toHaveBeenCalled();
});

test('without animation everything lands at once', async () => {
  const layouts = three();
  const { offset, motion, result } = await setup(layouts, 9308, false);
  const apply = jest.fn();
  await act(async () => result.current.collapse('1', apply, metrics));
  expect(apply).toHaveBeenCalledTimes(1);
  expect(offset.value).toBe(9308 - metrics.clippedHeight);
  expect(motion.veil).not.toHaveBeenCalled();
  expect(motion.slide).not.toHaveBeenCalled();
});

test('expanding leaves the text alone and lets what follows slide off the screen', async () => {
  const layouts = [layout(0, 800), layout(800, 500), layout(1300, 4000)];
  const { offset, motion, result, list } = await setup(layouts, 500);
  const apply = jest.fn();
  await act(async () => result.current.expand('1', apply, metrics));
  expect(apply).toHaveBeenCalledTimes(1);
  // It starts where it was (8500 above its new place) and leaves at the bottom.
  const kept = onScreen(layouts[1], 500).top + KEPT;
  expect(motion.slide).toHaveBeenCalledWith({
    id: '1',
    index: 1,
    from: -8500,
    to: -8500 + (VIEWPORT - kept),
  });
  expect(offset.value).toBe(500);
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('expanding a short remainder ends exactly at the new place', async () => {
  const layouts = [layout(0, 800), layout(800, 500), layout(1300, 4000)];
  const { motion, result } = await setup(layouts, 700);
  await act(async () =>
    result.current.expand('1', jest.fn(), {
      clippedHeight: 60,
      keptBottom: KEPT,
    }),
  );
  expect(motion.slide).toHaveBeenCalledWith(
    expect.objectContaining({ from: -60, to: 0 }),
  );
});

test('a drag leaves the position to the reader', async () => {
  const layouts = three();
  const { list, result } = await setup(layouts, 5000);
  await act(async () => result.current.collapse('1', jest.fn(), metrics));
  await act(async () => result.current.release());
  layouts[0] = layout(0, 760);
  layouts[1] = layout(760, 500);
  await act(async () => result.current.onCommitLayout());
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('cancelling or changing the list stops the motion and the holding', async () => {
  for (const drop of ['cancel', 'scope'] as const) {
    const layouts = three();
    const { list, motion, result, rerender } = await setup(layouts, 5000);
    await act(async () => result.current.collapse('1', jest.fn(), metrics));
    motion.stop.mockClear();
    if (drop === 'cancel') await act(async () => result.current.cancel());
    else await rerender({ scope: 'other' });
    expect(motion.stop).toHaveBeenCalled();
    layouts[1] = layout(760, 500);
    await act(async () => result.current.onCommitLayout());
    expect(list.scrollToOffset).not.toHaveBeenCalled();
  }
});

test('does not repeat a correction the list has already made itself', async () => {
  const layouts = three();
  const { list, offset, nudgeBy, result } = await setup(layouts, 9308);
  await act(async () => result.current.collapse('1', jest.fn(), metrics));
  layouts[1] = layout(800, 500);
  layouts[2] = layout(1300, 4000);
  const before = onScreen(layouts[1], offset.value);
  // The card above is drawn again, first with a shorter stand-in for its text.
  // The list keeps the answer in place and says so.
  layouts[0] = layout(0, 430);
  layouts[1] = layout(430, 500);
  offset.value -= 370;
  await act(async () => {
    result.current.onListShift(-370);
    result.current.onCommitLayout();
  });
  expect(nudgeBy).not.toHaveBeenCalled();
  expect(list.scrollToOffset).not.toHaveBeenCalled();
  expect(onScreen(layouts[1], offset.value)).toEqual(before);
});

test('a position reported late does not undo what the list has corrected since', async () => {
  const layouts = three();
  const { offset, nudgeBy, result } = await setup(layouts, 9308);
  await act(async () => result.current.collapse('1', jest.fn(), metrics));
  layouts[1] = layout(800, 500);
  layouts[2] = layout(1300, 4000);
  const collapsed = offset.value;
  const before = onScreen(layouts[1], offset.value);
  // The card above shrinks to its stand-in and grows back with its text.
  for (const change of [-370, 370]) {
    layouts[0] = layout(0, layouts[0].height + change);
    layouts[1] = layout(layouts[1].y + change, 500);
    offset.value += change;
    await act(async () => result.current.onListShift(change));
  }
  // Only now does the phone get round to reporting the first two moves.
  for (const late of [collapsed, collapsed - 370])
    await act(async () => {
      result.current.onScroll(late);
      result.current.onCommitLayout();
    });
  expect(nudgeBy).not.toHaveBeenCalled();
  expect(onScreen(layouts[1], offset.value)).toEqual(before);
});

test('once the answer is no longer held, the reported position counts again', async () => {
  const layouts = three();
  const { offset, shiftBy, result } = await setup(layouts, 9308);
  await act(async () => result.current.collapse('1', jest.fn(), metrics));
  layouts[1] = layout(800, 500);
  layouts[2] = layout(1300, 4000);
  // The list ended up a little further than it was told to.
  offset.value += 30;
  await act(async () => result.current.onScroll(offset.value));
  await act(async () => jest.advanceTimersByTime(1000));
  layouts[1] = layout(800, 9000);
  layouts[2] = layout(9800, 4000);
  shiftBy.mockClear();
  offset.value = 9308;
  await act(async () => result.current.onScroll(offset.value));
  await act(async () => result.current.collapse('1', jest.fn(), metrics));
  expect(shiftBy).toHaveBeenCalledWith(-8500, 8500, 808);
});

test('the rows on screen are laid out for the shorter answer before the list moves', async () => {
  const layouts = three();
  const { shiftBy, result } = await setup(layouts, 9308);
  let next = 0;
  shiftBy.mockImplementation(() => {
    next = layouts[2].y;
    return true;
  });
  await act(async () => result.current.collapse('1', jest.fn(), metrics));
  expect(next).toBe(9800 - metrics.clippedHeight);
});

test('follows the answer if a card above changes height during the collapse, then stops', async () => {
  const layouts = three();
  const { list, offset, nudgeBy, result } = await setup(layouts, 5000);
  await act(async () => result.current.collapse('1', jest.fn(), metrics));
  // The card above is drawn again and turns out 40px shorter.
  layouts[0] = layout(0, 760);
  layouts[1] = layout(760, 500);
  await act(async () => result.current.onCommitLayout());
  expect(onScreen(layouts[1], offset.value).top).toBe(HEADER);
  // A scroll command could land a frame apart from the new height.
  expect(list.scrollToOffset).not.toHaveBeenCalled();

  await act(async () => jest.advanceTimersByTime(1000));
  nudgeBy.mockClear();
  layouts[0] = layout(0, 700);
  layouts[1] = layout(700, 500);
  await act(async () => result.current.onCommitLayout());
  expect(nudgeBy).not.toHaveBeenCalled();
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});

test('keeps the same answer in place after a prepend and a header resize', async () => {
  const layouts = [layout(0, 800), layout(800, 4000)];
  const { list, offset, nudgeBy, result } = await setup(layouts, 600);
  await act(async () => result.current.collapse('1', jest.fn()));
  // A selected answer is inserted above both cards while the header grows.
  list.props.data.unshift({ type: 'answer', id: 'inserted' });
  layouts.splice(0, 2, layout(0, 200), layout(200, 800), layout(1000, 600));
  list.getFirstItemOffset.mockReturnValue(FIRST_ITEM_OFFSET + 50);
  await act(async () => result.current.onCommitLayout());
  expect(offset.value).toBe(850);
  list.props.data.pop();
  nudgeBy.mockClear();
  await act(async () => result.current.onCommitLayout());
  expect(nudgeBy).not.toHaveBeenCalled();
  expect(list.scrollToOffset).not.toHaveBeenCalled();
});
