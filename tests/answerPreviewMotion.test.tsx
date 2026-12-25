import { act, fireEvent, render } from '@testing-library/react-native';
import { createRef, type ReactNode } from 'react';
import {
  PixelRatio,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  AnswerPreviewStage,
  AnswerSlideRow,
  useAnswerPreviewMotion,
} from '../src/components/answerPreviewMotion';

let mockPerformanceMode = false;
jest.mock('../src/store/useSettingsStore', () => ({
  useSettingsStore: (
    selector: (state: {
      performanceMode: boolean;
      surfaceStyle: string;
    }) => unknown,
  ) =>
    selector({ performanceMode: mockPerformanceMode, surfaceStyle: 'layered' }),
}));
jest.mock('../src/components/Themed', () => ({
  useRuntimeThemeColors: () => ({
    background: '#eeeeee',
    backgroundSecondary: '#ffffff',
  }),
}));

// The public entry also loads the native text renderer.
jest.mock('../src/features/rich-content', () =>
  jest.requireActual(
    '../src/features/rich-content/components/CollapseSlideView',
  ),
);

type Motion = ReturnType<typeof useAnswerPreviewMotion>;
let current: Motion;

/** Stands in for FlashList's invisible anchor, the first child it scrolls. */
function Anchor(_props: { scrollAnchorRef: unknown }) {
  return null;
}
const scrollBy = jest.fn();

function Host({
  anchor = true,
  handle = { scrollBy },
  list,
  onScroll,
  onScrollBeginDrag,
  onMomentumScrollEnd,
}: {
  anchor?: boolean;
  handle?: { scrollBy: (offset: number) => void };
  list?: ReactNode;
  onScroll?: () => void;
  onScrollBeginDrag?: () => void;
  onMomentumScrollEnd?: () => void;
}) {
  current = useAnswerPreviewMotion();
  const Scroll = current.renderScrollComponent;
  return (
    <AnswerPreviewStage stage={current.stage}>
      <Scroll
        testID="list"
        ref={createRef<ScrollViewInstance>()}
        onScroll={onScroll}
        onScrollBeginDrag={onScrollBeginDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
      >
        {anchor ? <Anchor scrollAnchorRef={{ current: handle }} /> : null}
        {list}
      </Scroll>
    </AnswerPreviewStage>
  );
}

const rows = [0, 1, 2].map((index) => (
  <AnswerSlideRow key={index} index={index}>
    <Text>{`row ${index}`}</Text>
  </AnswerSlideRow>
));

beforeEach(() => {
  jest.useFakeTimers();
  mockPerformanceMode = false;
  scrollBy.mockClear();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

const rowStyle = (host: Awaited<ReturnType<typeof render>>, index: number) =>
  StyleSheet.flatten(host.getByTestId(`answer-slide-row:${index}`).props.style);
const animatedPart = (
  host: Awaited<ReturnType<typeof render>>,
  index: number,
) => rowStyle(host, index).transform?.[0].translateY;
// Position and animation belong to one view: were they split over a parent and
// its child, native touches would miss the child once both are at rest.
const translation = (host: Awaited<ReturnType<typeof render>>, index: number) =>
  (rowStyle(host, index).top ?? 0) + animatedPart(host, index);

test('moves the list through its own anchor and keeps room below until the slide is over', async () => {
  await render(<Host />);
  await act(async () => {
    expect(current.shiftBy(-8500, 8500, 808)).toBe(true);
  });
  expect(scrollBy).toHaveBeenCalledWith(-8500);
  // Shrinking first would make the native list jump to its new end. With just
  // the same length as before, Android draws the new rows at the old position
  // for one frame: nothing tells the list to redraw itself.
  expect(current.extraBottom).toBeGreaterThan(8500);
  expect(current.extraBottom).toBeLessThan(8510);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(current.extraBottom).toBe(0);
});

test('passes on where the list moves by itself, but not its own moves', async () => {
  const handle = { scrollBy };
  const listShift = jest.fn();
  await render(<Host handle={handle} />);
  current.listShift.current = listShift;
  await act(async () => {
    current.shiftBy(-8500, 8500, 808);
    expect(current.nudgeBy(40)).toBe(true);
  });
  expect(scrollBy.mock.calls).toEqual([[-8500], [40]]);
  expect(listShift).not.toHaveBeenCalled();
  // FlashList calls the same handle when a row above changes height.
  handle.scrollBy(-370);
  expect(scrollBy).toHaveBeenLastCalledWith(-370);
  expect(listShift.mock.calls).toEqual([[-370]]);
});

test('gives a list without an anchor one of its own', async () => {
  // FlashList has none while it does not keep its visible rows in place.
  const host = await render(<Host anchor={false} />);
  const list = host.getByTestId('list');
  expect(list.props.maintainVisibleContentPosition).toMatchObject({
    minIndexForVisible: 0,
  });
  const top = () =>
    StyleSheet.flatten(host.getByTestId('list-scroll-anchor').props.style).top;
  const before = top();
  await act(async () => {
    expect(current.shiftBy(-500, 500, 400)).toBe(true);
  });
  expect(top() - before).toBe(-500);
  expect(current.extraBottom).toBeGreaterThan(500);
});

test('only what follows the answer starts from its old place, and everything rests afterwards', async () => {
  const host = await render(<Host list={rows} />);
  await act(async () =>
    current.motion.slide({ id: 'a', index: 1, from: 500, to: 0 }),
  );
  expect(translation(host, 0)).toBe(0);
  expect(translation(host, 1)).toBe(0);
  expect(translation(host, 2)).toBe(500);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(translation(host, 2)).toBe(0);
});

test('stopping a slide puts everything in its final place', async () => {
  const host = await render(<Host list={rows} />);
  await act(async () =>
    current.motion.slide({ id: 'a', index: 1, from: -8500, to: -8000 }),
  );
  expect(translation(host, 2)).toBe(-8500);
  await act(async () => current.motion.stop());
  expect(translation(host, 2)).toBe(0);
});

test('later slides start from the right place although each row keeps its last animated value', async () => {
  const host = await render(<Host list={rows} />);
  const glide = async (index: number, from: number, to: number) => {
    await act(async () => current.motion.slide({ id: 'a', index, from, to }));
    const start = [0, 1, 2].map((row) => translation(host, row));
    const inner = [0, 1, 2].map((row) => animatedPart(host, row));
    await act(async () => jest.advanceTimersByTime(1000));
    expect([0, 1, 2].map((row) => translation(host, row))).toEqual([0, 0, 0]);
    return { start, inner };
  };
  await glide(1, -8500, -8000);
  // The native views still hold the 500 they moved by.
  expect(await glide(0, 300, 0)).toEqual({
    start: [0, 300, 300],
    inner: [0, 0, 500],
  });
  expect(await glide(1, 400, 0)).toEqual({
    start: [0, 0, 400],
    inner: [0, -300, 200],
  });
});

test('softens the replaced text only down to the given edge, and never hides it', async () => {
  const host = await render(<Host list={<View />} />);
  await act(async () => current.motion.veil(480));
  const style = StyleSheet.flatten(host.getByTestId('answer-veil').props.style);
  expect(style.height).toBe(480);
  expect(style.opacity).toBeLessThan(1);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(host.queryByTestId('answer-veil')).toBeNull();
});

test('tells the list its new position before the new layout, so it draws the right rows', async () => {
  const onScroll = jest.fn();
  const host = await render(<Host onScroll={onScroll} />);
  await act(async () => {
    current.shiftBy(-8500, 8500, 808);
  });
  // Nothing was scrolled yet: there is no position to correct.
  expect(onScroll).not.toHaveBeenCalled();
  const nativeEvent = {
    contentOffset: { x: 0, y: 9308 },
    contentSize: { width: 400, height: 20000 },
    layoutMeasurement: { width: 400, height: 800 },
  };
  await fireEvent(host.getByTestId('list'), 'scrollBeginDrag', {});
  await fireEvent(host.getByTestId('list'), 'scroll', { nativeEvent });
  onScroll.mockClear();
  await act(async () => {
    current.shiftBy(-8500, 8500, 808);
  });
  // The second report has no speed, so the list does not draw further ahead.
  expect(onScroll).toHaveBeenCalledTimes(2);
  expect(onScroll).toHaveBeenLastCalledWith(
    expect.objectContaining({
      nativeEvent: { ...nativeEvent, contentOffset: { x: 0, y: 808 } },
    }),
  );
});

test('positions sent before the list moved do not send it back', async () => {
  const onScroll = jest.fn();
  const host = await render(<Host onScroll={onScroll} />);
  const eventAt = (y: number) => ({
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 400, height: 20000 },
      layoutMeasurement: { width: 400, height: 800 },
    },
  });
  const arrives = async (y: number) => {
    onScroll.mockClear();
    await fireEvent(host.getByTestId('list'), 'scroll', eventAt(y));
    return onScroll.mock.calls.length;
  };
  expect(await arrives(9308)).toBe(1);
  await act(async () => {
    current.shiftBy(-8500, 8500, 808);
  });
  // The list was still coasting: these were on their way already.
  expect(await arrives(9330)).toBe(0);
  expect(await arrives(9400)).toBe(0);
  expect(await arrives(808)).toBe(1);
  // From here on the reader can go anywhere, also back down.
  expect(await arrives(9400)).toBe(1);
});

test('the list may end up elsewhere when rows above change height meanwhile', async () => {
  const handle = { scrollBy };
  const onScroll = jest.fn();
  const host = await render(<Host handle={handle} onScroll={onScroll} />);
  const at = (y: number) => ({
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 400, height: 20000 },
      layoutMeasurement: { width: 400, height: 800 },
    },
  });
  await act(async () => {
    current.shiftBy(-200, 200, 1000);
  });
  handle.scrollBy(120);
  onScroll.mockClear();
  // Nearer to where it came from than to where it was sent.
  await fireEvent.scroll(host.getByTestId('list'), at(1120));
  expect(onScroll).toHaveBeenCalledTimes(1);
});

test('a list that never reports the move follows the reader again once dragged', async () => {
  const onScroll = jest.fn();
  const onScrollBeginDrag = jest.fn();
  const host = await render(
    <Host onScroll={onScroll} onScrollBeginDrag={onScrollBeginDrag} />,
  );
  await act(async () => {
    current.shiftBy(-8500, 8500, 808);
  });
  const event = { nativeEvent: { contentOffset: { x: 0, y: 9400 } } };
  // However long the move takes, a busy phone can still be behind.
  await act(async () => jest.advanceTimersByTime(3000));
  await fireEvent(host.getByTestId('list'), 'scroll', event);
  expect(onScroll).not.toHaveBeenCalled();
  await fireEvent(host.getByTestId('list'), 'scrollBeginDrag', event);
  expect(onScrollBeginDrag).toHaveBeenCalledTimes(1);
  await fireEvent(host.getByTestId('list'), 'scroll', event);
  expect(onScroll).toHaveBeenCalledTimes(1);
});

test('the end of an earlier glide is reported from the new position', async () => {
  const onMomentumScrollEnd = jest.fn();
  const host = await render(<Host onMomentumScrollEnd={onMomentumScrollEnd} />);
  const endsAt = async (y: number) => {
    await fireEvent(host.getByTestId('list'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 0, y } },
    });
    return onMomentumScrollEnd.mock.lastCall?.[0].nativeEvent.contentOffset.y;
  };
  expect(await endsAt(9308)).toBe(9308);
  await act(async () => {
    current.shiftBy(-8500, 8500, 808);
  });
  // The header would show its title again for a position left behind.
  expect(await endsAt(9700)).toBe(808);
  expect(await endsAt(820)).toBe(820);
});

test('marks a position it only announces, for what has to wait until the list is there', async () => {
  const announced: boolean[] = [];
  const onScroll = () => announced.push(current.announcing.current);
  const host = await render(<Host onScroll={onScroll} />);
  await fireEvent(host.getByTestId('list'), 'scroll', {
    nativeEvent: { contentOffset: { x: 0, y: 9308 } },
  });
  await act(async () => {
    current.shiftBy(-8500, 8500, 808);
  });
  expect(announced).toEqual([false, true, true]);
  await fireEvent(host.getByTestId('list'), 'scroll', {
    nativeEvent: { contentOffset: { x: 0, y: 808 } },
  });
  expect(announced).toEqual([false, true, true, false]);
});

test('distances are whole pixels, so text at rest is not drawn between two of them', async () => {
  const host = await render(<Host list={rows} />);
  await act(async () =>
    current.motion.slide({ id: 'a', index: 1, from: 500.123, to: 0 }),
  );
  const whole = PixelRatio.roundToNearestPixel(500.123);
  expect(whole).not.toBe(500.123);
  expect(translation(host, 2)).toBe(whole);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(translation(host, 2)).toBe(0);
  expect(animatedPart(host, 2)).toBe(-whole);
});

test('performance mode turns the motion off', async () => {
  mockPerformanceMode = true;
  await render(<Host />);
  expect(current.motion.animated).toBe(false);
});

test('知道列表滚到哪里、最多能滚到哪里', async () => {
  const host = await render(<Host />);
  const view = host.getByTestId('list');
  await fireEvent(view, 'layout', { nativeEvent: { layout: { height: 800 } } });
  await fireEvent(view, 'contentSizeChange', 400, 2000);
  expect(current.getViewport()).toEqual({
    offset: 0,
    maxOffset: 1200,
    height: 800,
  });
  await fireEvent(view, 'scroll', {
    nativeEvent: { contentOffset: { x: 0, y: 300 } },
  });
  expect(current.getViewport().offset).toBe(300);
});
