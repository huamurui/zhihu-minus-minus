import { act, render } from '@testing-library/react-native';
import { createRef, type ReactNode } from 'react';
import { type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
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

function Host({ anchor = true, list }: { anchor?: boolean; list?: ReactNode }) {
  current = useAnswerPreviewMotion();
  const Scroll = current.renderScrollComponent;
  return (
    <AnswerPreviewStage stage={current.stage}>
      <Scroll ref={createRef<ScrollViewInstance>()}>
        {anchor ? <Anchor scrollAnchorRef={{ current: { scrollBy } }} /> : null}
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

const partOf = (
  host: Awaited<ReturnType<typeof render>>,
  index: number,
  part: string,
) =>
  StyleSheet.flatten(
    host.getByTestId(`answer-slide-row:${index}${part}`).props.style,
  ).transform?.[0].translateY;
const translation = (host: Awaited<ReturnType<typeof render>>, index: number) =>
  partOf(host, index, '-base') + partOf(host, index, '');

test('moves the list through its own anchor and keeps room below until the slide is over', async () => {
  await render(<Host />);
  await act(async () => {
    expect(current.shiftBy(-8500, 8500)).toBe(true);
  });
  expect(scrollBy).toHaveBeenCalledWith(-8500);
  // Shrinking first would make the native list jump to its new end.
  expect(current.extraBottom).toBe(8500);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(current.extraBottom).toBe(0);
});

test('reports that it cannot move a list without an anchor', async () => {
  await render(<Host anchor={false} />);
  await act(async () => {
    expect(current.shiftBy(-8500, 8500)).toBe(false);
  });
  expect(current.extraBottom).toBe(0);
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
    const inner = [0, 1, 2].map((row) => partOf(host, row, ''));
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

test('covers down to the given edge before it reports back, then uncovers', async () => {
  const host = await render(<Host list={<View />} />);
  const ready = jest.fn();
  await act(async () => current.motion.cover(480, ready));
  expect(
    StyleSheet.flatten(host.getByTestId('answer-cover').props.style).height,
  ).toBe(480);
  expect(ready).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(300));
  expect(ready).toHaveBeenCalledTimes(1);
  expect(host.queryByTestId('answer-cover')).toBeTruthy();
  await act(async () => current.motion.reveal());
  await act(async () => jest.advanceTimersByTime(1000));
  expect(host.queryByTestId('answer-cover')).toBeNull();
});

test('stopping while covered never reports back', async () => {
  const host = await render(<Host />);
  const ready = jest.fn();
  await act(async () => current.motion.cover(480, ready));
  await act(async () => current.motion.stop());
  await act(async () => jest.advanceTimersByTime(1000));
  expect(ready).not.toHaveBeenCalled();
  expect(host.queryByTestId('answer-cover')).toBeNull();
});

test('performance mode turns the motion off', async () => {
  mockPerformanceMode = true;
  await render(<Host />);
  expect(current.motion.animated).toBe(false);
});
