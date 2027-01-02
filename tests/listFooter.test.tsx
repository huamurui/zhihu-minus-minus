import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { LIST_FOOTER_HEIGHT, ListFooter } from '../src/components/ListFooter';
import { useSettingsStore } from '../src/store/useSettingsStore';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/ThemedLoadingIndicator', () => {
  const { View } = jest.requireActual('react-native');
  return {
    ThemedLoadingIndicator: ({ animating = true }: { animating?: boolean }) => (
      <View testID={animating ? 'spinning' : 'still'} />
    ),
  };
});

const base = { count: 20, loading: false, hasMore: false };

test('every state has the same height, above the navigation bar', async () => {
  const host = await render(<ListFooter {...base} />);
  for (const props of [
    base,
    { ...base, hasMore: true },
    { ...base, loading: true },
    { ...base, failed: true, onRetry: jest.fn() },
    { ...base, count: 2 },
  ]) {
    await host.rerender(<ListFooter {...props} />);
    const [row, space] = host.container
      .queryAll((node) => node.type === 'View')
      .map((node) => StyleSheet.flatten(node.props.style))
      .filter((style) => style?.height !== undefined && style.height !== 44);
    expect(row).toMatchObject({
      height: LIST_FOOTER_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
    });
    expect(space).toEqual({ height: 34 });
  }
});

test('the end is only pointed out in a list long enough to scroll', async () => {
  const host = await render(<ListFooter {...base} />);
  expect(host.getByText('没有更多了')).toBeTruthy();
  await host.rerender(<ListFooter {...base} count={7} />);
  expect(host.queryByText('没有更多了')).toBeNull();
  await host.rerender(<ListFooter {...base} count={7} endTextFrom={4} />);
  expect(host.getByText('没有更多了')).toBeTruthy();
  await host.rerender(<ListFooter {...base} count={0} />);
  expect(host.container.children).toHaveLength(0);
});

test('the ring only spins while something loads', async () => {
  const host = await render(<ListFooter {...base} hasMore />);
  expect(host.queryByTestId('still')).toBeNull();
  expect(host.queryByTestId('spinning')).toBeNull();
  await host.rerender(<ListFooter {...base} hasMore loading />);
  expect(host.getByTestId('spinning')).toBeTruthy();
  await host.rerender(<ListFooter {...base} hasMore hint="继续上滑加载" />);
  expect(host.getByText('继续上滑加载')).toBeTruthy();
  expect(host.queryByTestId('still')).toBeNull();
});

test('a failed page can be asked for again, even when nothing is listed', async () => {
  const onRetry = jest.fn();
  const host = await render(
    <ListFooter
      count={0}
      loading={false}
      hasMore
      failed
      failedText="更多评论加载失败"
      onRetry={onRetry}
    />,
  );
  expect(host.getByText('更多评论加载失败')).toBeTruthy();
  await fireEvent.press(host.getByText('重新加载'));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test('a card that already leaves space below itself does not push the text off centre', async () => {
  const rowOf = (host: Awaited<ReturnType<typeof render>>) =>
    host.container
      .queryAll((node) => node.type === 'View')
      .map((node) => StyleSheet.flatten(node.props.style))
      .find((style) => style?.height === LIST_FOOTER_HEIGHT);
  const host = await render(<ListFooter {...base} cardGap={10} />);
  // Above the text: the card's own space plus half of the row. Below: the half.
  expect(rowOf(host)).toMatchObject({ marginTop: -10 });
  await host.rerender(<ListFooter {...base} />);
  expect(rowOf(host)?.marginTop).toBeCloseTo(0);
  // The flat style has no space between cards.
  await act(async () => useSettingsStore.setState({ surfaceStyle: 'flat' }));
  await host.rerender(<ListFooter {...base} cardGap={10} />);
  expect(rowOf(host)?.marginTop).toBeCloseTo(0);
});
