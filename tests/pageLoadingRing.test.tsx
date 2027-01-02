import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Dimensions, Platform, StyleSheet } from 'react-native';
import { getColumn, getColumnItems } from '../src/api/zhihu/column';
import ColumnDetail from '../src/app/column/[id]';
import { PageLoadingRing } from '../src/components/PageLoadingRing';

jest.mock('@shopify/flash-list', () => ({
  FlashList: (props: {
    data: unknown[];
    ListHeaderComponent: () => ReactElement;
    ListEmptyComponent: () => ReactElement;
  }) => (
    <>
      {props.ListHeaderComponent()}
      {props.data.length === 0 ? props.ListEmptyComponent() : null}
    </>
  ),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: 'c_1' }),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('../src/components/ImagePreviewModal', () => ({
  ImagePreviewModal: () => null,
}));
jest.mock('../src/api/client', () => ({
  hasAuthenticationCookie: () => false,
}));
jest.mock('../src/api/zhihu/history', () => ({ recordReadHistory: jest.fn() }));
jest.mock('../src/features/adaptive-layout/usePaneRouter', () => ({
  usePaneRouter: () => ({ push: jest.fn() }),
}));
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/FollowButton', () => ({
  FollowButton: () => null,
}));
jest.mock('../src/components/QueryErrorView', () => ({
  QueryErrorView: () => null,
}));
jest.mock('../src/components/StableAvatar', () => ({
  StableAvatar: () => null,
}));
jest.mock('../src/components/Themed', () => {
  const native = jest.requireActual('react-native');
  return { Text: native.Text, View: native.View, useThemeColor: () => '#00f' };
});
jest.mock('../src/hooks/useOptimisticToggle', () => ({
  useOptimisticToggle: () => ({ mutate: jest.fn(), isPending: false }),
}));
jest.mock('../src/store/useSettingsStore', () => ({
  useSettingsStore: () => false,
}));
jest.mock('react-native-reanimated', () => ({}));
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => null,
}));
jest.mock('../src/api/zhihu/column', () => ({
  getColumn: jest.fn(),
  getColumnItems: jest.fn(),
  followColumn: jest.fn(),
  unfollowColumn: jest.fn(),
}));

const ringTop = () =>
  StyleSheet.flatten(screen.getByLabelText('正在加载').props.style)
    .top as number;
const oldRings = () =>
  screen.container.queryAll((node) => node.type === 'ActivityIndicator').length;

test('头部不高时加载圈不动，头部高到会压住它时才往下让', async () => {
  await render(<PageLoadingRing />);
  const top = ringTop();
  await screen.rerender(<PageLoadingRing clearOf={top / 2} />);
  expect(ringTop()).toBe(top);
  await screen.rerender(<PageLoadingRing clearOf={top + 100} />);
  expect(ringTop()).toBeGreaterThan(top + 100);
});

test('头部比屏幕还高时，加载圈仍留在屏幕里', async () => {
  const { height } = Dimensions.get('window');
  await render(<PageLoadingRing clearOf={height * 3} />);
  expect(ringTop()).toBeLessThan(height);
});

test('专栏资料和列表先后到时，一直是同一个加载圈，位置不变', async () => {
  let showColumn: (value: unknown) => void = () => undefined;
  let showItems: (value: unknown) => void = () => undefined;
  jest.mocked(getColumn).mockReturnValue(
    new Promise((resolve) => {
      showColumn = resolve;
    }) as never,
  );
  jest.mocked(getColumnItems).mockReturnValue(
    new Promise((resolve) => {
      showItems = resolve;
    }) as never,
  );
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={client}>
      <ColumnDetail />
    </QueryClientProvider>,
  );
  const top = ringTop();
  expect(top).toBeLessThan(Dimensions.get('window').height);
  expect(oldRings()).toBe(0);

  await act(async () => showColumn({ id: 'c_1', title: '专栏' }));
  await waitFor(() => expect(screen.getByText('专栏')).toBeTruthy());
  await fireEvent(screen.getByTestId('column-header'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 180 } },
  });
  expect(ringTop()).toBe(top);
  expect(oldRings()).toBe(0);

  await act(async () => showItems({ data: [], paging: { is_end: true } }));
  await waitFor(() => expect(screen.queryByLabelText('正在加载')).toBeNull());
  await screen.unmount();
  client.clear();
});

test('iOS 首次加载使用系统指示器', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'ios');
  try {
    const { ThemedLoadingIndicator } = jest.requireActual<
      typeof import('../src/components/ThemedLoadingIndicator')
    >('../src/components/ThemedLoadingIndicator');
    const host = await render(
      <ThemedLoadingIndicator initial testID="initial-spinner" />,
    );
    expect(host.getByTestId('initial-spinner')).toBeTruthy();
    expect(oldRings()).toBe(1);
  } finally {
    os.restore();
  }
});
