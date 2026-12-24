import { act, fireEvent, render } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import {
  getHomeNavigationMetrics,
  ScrollableNavigationRow,
} from '../src/components/home/ScrollableNavigationRow';
import { mockStripScrollTo } from './reactiveReanimated';

jest.mock('react-native-reanimated', () =>
  jest
    .requireActual<typeof import('./reactiveReanimated')>(
      './reactiveReanimated',
    )
    .createReactiveReanimated(),
);

beforeEach(() => mockStripScrollTo.mockClear());

const ITEM = { itemWidth: 44, itemStride: 64, itemInset: 10 };
const layout = (width: number) => ({
  nativeEvent: { layout: { width, height: 64, x: 0, y: 0 } },
});
/** 不连着翻页手势的一行，停在第 `selected` 项。 */
const still = (selected: number) =>
  ({ value: selected }) as SharedValue<number>;

test.each([61, 101, 125, 320, 600])(
  'home controls retain a usable target and scrollable content in a %s-wide pane',
  (paneWidth) => {
    const metrics = getHomeNavigationMetrics(paneWidth, 3);
    expect(metrics.bottomViewportWidth).toBeGreaterThanOrEqual(44);
    expect(metrics.bottomViewportWidth).toBeLessThanOrEqual(paneWidth);
    expect(metrics.bottomButtonWidth).toBeGreaterThanOrEqual(44);
    expect(metrics.bottomContentWidth).toBeGreaterThanOrEqual(
      metrics.bottomViewportWidth,
    );
    expect(metrics.bottomItemWidth * 3).toBe(metrics.bottomContentWidth);
    expect(
      paneWidth - 2 * metrics.topInset - 2 * metrics.topPadding,
    ).toBeGreaterThanOrEqual(54);
  },
);

test.each([101, 125])(
  'scrolls the selected control into a %s-wide viewport and retains working actions',
  async (viewportWidth) => {
    const labels = ['首页', '发布', '我的', '搜索'];
    const actions = labels.map(() => jest.fn());
    let progress = still(0);
    function Row() {
      const { useSharedValue } = jest.requireMock('react-native-reanimated');
      progress = useSharedValue(0);
      return (
        <ScrollableNavigationRow
          testID="navigation"
          contentWidth={4 * 64}
          itemCount={4}
          {...ITEM}
          progress={progress}
        >
          {labels.map((label, index) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={actions[index]}
            >
              <Text>{label}</Text>
            </Pressable>
          ))}
        </ScrollableNavigationRow>
      );
    }
    const host = await render(<Row />);
    await fireEvent(
      host.getByTestId('navigation'),
      'layout',
      layout(viewportWidth),
    );
    expect(mockStripScrollTo).not.toHaveBeenCalled();

    for (let selected = 0; selected < labels.length; selected += 1) {
      await act(async () => {
        progress.value = selected;
      });
      const offset = mockStripScrollTo.mock.calls.at(-1)?.[0] ?? 0;
      expect(offset).toBeLessThanOrEqual(selected * 64 + 10);
      expect(offset + viewportWidth).toBeGreaterThanOrEqual(selected * 64 + 54);
      await fireEvent.press(
        host.getByRole('button', { name: labels[selected] }),
      );
      expect(actions[selected]).toHaveBeenCalledTimes(1);
    }
  },
);

test('rechecks the active control after shrinking and restores the origin when expanded', async () => {
  const host = await render(
    <ScrollableNavigationRow
      testID="navigation"
      contentWidth={256}
      itemCount={4}
      {...ITEM}
      progress={still(3)}
    >
      <Text>搜索</Text>
    </ScrollableNavigationRow>,
  );
  const resize = (width: number) =>
    fireEvent(host.getByTestId('navigation'), 'layout', layout(width));
  await resize(400);
  expect(mockStripScrollTo).not.toHaveBeenCalled();
  await resize(101);
  const offset = mockStripScrollTo.mock.calls.at(-1)?.[0] ?? 0;
  expect(offset).toBeLessThanOrEqual(202);
  expect(offset + 101).toBeGreaterThanOrEqual(246);
  await resize(400);
  expect(mockStripScrollTo).toHaveBeenLastCalledWith(0);
});

test('scrolls only when the controls overflow, so a slightly sideways tap still presses', async () => {
  const row = (contentWidth: number) => (
    <ScrollableNavigationRow
      testID="navigation"
      contentWidth={contentWidth}
      itemCount={4}
      {...ITEM}
      progress={still(0)}
    >
      <Text>导航</Text>
    </ScrollableNavigationRow>
  );
  const host = await render(row(337));
  const viewport = () => host.getByTestId('navigation');
  expect(viewport().props.scrollEnabled).toBe(false);
  // A hairline border makes the viewport a fraction narrower than the content.
  await fireEvent(viewport(), 'layout', {
    nativeEvent: { layout: { width: 336.43, height: 64, x: 0, y: 0 } },
  });
  expect(viewport().props.scrollEnabled).toBe(false);
  await host.rerender(row(4 * 64));
  await fireEvent(viewport(), 'layout', {
    nativeEvent: { layout: { width: 101, height: 64, x: 0, y: 0 } },
  });
  expect(viewport().props.scrollEnabled).toBe(true);
});
