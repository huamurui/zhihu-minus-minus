import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { getColumn, getColumnItems } from '../src/api/zhihu/column';
import ColumnDetail from '../src/app/column/[id]';
import { getRefreshProps } from './helpers/refreshControl';

let mockRefreshControl: ReactNode;
jest.mock('@shopify/flash-list', () => ({
  FlashList: (props: {
    data: unknown[];
    refreshControl: ReactNode;
    ListHeaderComponent: () => ReactElement;
    ListEmptyComponent: () => ReactElement;
  }) => {
    mockRefreshControl = props.refreshControl;
    return (
      <>
        {props.ListHeaderComponent()}
        {props.data.length === 0 ? props.ListEmptyComponent() : null}
      </>
    );
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: 'c_1' }),
  useRouter: () => ({ push: jest.fn() }),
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
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => null,
}));
jest.mock('../src/components/ImagePreviewModal', () => ({
  ImagePreviewModal: () => null,
}));
jest.mock('../src/api/zhihu/column', () => ({
  getColumn: jest.fn(),
  getColumnItems: jest.fn(),
  followColumn: jest.fn(),
  unfollowColumn: jest.fn(),
}));

const rings = (host: Awaited<ReturnType<typeof render>>) =>
  host.queryAllByLabelText('正在加载').length +
  host.container.queryAll((node) => node.type === 'ActivityIndicator').length;

test('专栏打开时只有一个加载圈，加载完之前拉不动', async () => {
  let showItems: (value: unknown) => void = () => undefined;
  jest
    .mocked(getColumn)
    .mockResolvedValue({ id: 'c_1', title: '专栏' } as never);
  jest.mocked(getColumnItems).mockReturnValue(
    new Promise((resolve) => {
      showItems = resolve;
    }) as never,
  );
  const client = new QueryClient();
  const host = await render(
    <QueryClientProvider client={client}>
      <ColumnDetail />
    </QueryClientProvider>,
  );
  expect(rings(host)).toBe(1);
  expect(getRefreshProps(mockRefreshControl).loading).toBe(true);

  await waitFor(() => expect(host.getByText('专栏')).toBeTruthy());
  expect(rings(host)).toBe(1);
  expect(getRefreshProps(mockRefreshControl).loading).toBe(true);

  await act(async () => showItems({ data: [], paging: { is_end: true } }));
  await waitFor(() =>
    expect(getRefreshProps(mockRefreshControl).loading).toBe(false),
  );
  expect(rings(host)).toBe(0);
  client.clear();
});
