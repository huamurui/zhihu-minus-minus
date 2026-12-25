import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import HomeScreen from '../src/app/(tabs)/index';
import { useAuthStore } from '../src/store/useAuthStore';
import { useSettingsStore } from '../src/store/useSettingsStore';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({}),
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: mockPush }),
}));
jest.mock('../src/api/client', () => ({}));
jest.mock('../src/components/GuestBootstrap', () => ({
  GuestBootstrap: () => null,
}));
jest.mock('../src/features/rich-content', () => ({}));
jest.mock('../src/api/zhihu/feed', () => ({
  ...jest.requireActual('../src/api/zhihu/feed'),
  getFeed: async () => ({ data: [], paging: { is_end: true } }),
}));
// 只关心列表空着时显示什么。
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({ ListEmptyComponent }: { ListEmptyComponent?: ReactElement }) =>
    ListEmptyComponent ?? null,
}));
jest.mock('../src/components/RecentMoments', () => ({
  RecentMoments: () => null,
}));
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => null,
}));
// 登录状态只放在内存里。
jest.mock('../src/store/useAuthStore', () => {
  const { create } = jest.requireActual('zustand');
  return {
    getAuthSessionVersion: () => 1,
    useAuthStore: create(() => ({ cookies: null, me: null, accounts: [] })),
  };
});
jest.mock('../src/hooks/useCollapsibleChromeScroll', () => ({
  useCollapsibleChromeScroll: () => () => {},
}));
jest.mock('../src/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('../src/hooks/useTabStripFollow', () => ({
  useTabStripFollow: () => ({
    scrollRef: { current: null },
    onScroll: () => {},
    setViewportWidth: () => {},
    setContentWidth: () => {},
    setTabLayout: () => {},
  }),
}));
jest.mock('react-native-reanimated', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: {
      ScrollView: jest.requireActual('react-native').ScrollView,
      View: jest.requireActual('react-native').View,
      createAnimatedComponent: (component: unknown) => component,
    },
    Extrapolate: {},
    interpolate: () => 0,
    useAnimatedReaction: () => {},
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useDerivedValue: (factory: () => unknown) => ({ value: factory() }),
    useEvent: (callback: unknown) => callback,
    useSharedValue: (value: unknown) => react.useRef({ value }).current,
    withSequence: (value: unknown) => value,
    withTiming: (value: unknown) => value,
  };
});
jest.mock('react-native-gesture-handler', () => ({
  Gesture: { Native: () => ({}) },
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('react-native-pager-view', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const { View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: class MockPager extends react.Component<{ children: ReactNode }> {
      setPage = jest.fn();
      setScrollEnabled = jest.fn();
      render() {
        return <View testID="pager" {...this.props} />;
      }
    },
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../src/hooks/useGuestBootstrap', () => ({
  useGuestBootstrap: () => ({ ready: true, attempt: null }),
}));
jest.mock('../src/components/DailyList', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return { DailyList: () => <Text>日报列表</Text> };
});
jest.mock('../src/components/home/GlassTopNavigation', () => ({
  GlassTopNavigation: () => null,
}));
jest.mock('../src/app/(tabs)/profile', () => () => null);
jest.mock('../src/app/(tabs)/publish', () => () => null);
let client: QueryClient;

async function openFollowing(cookies: string | null) {
  useAuthStore.setState({ cookies });
  await render(
    <QueryClientProvider client={client}>
      <HomeScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockPush.mockClear();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  useSettingsStore.setState({
    visibleTabs: ['following', 'publish', 'profile'],
    defaultTab: 'following',
    useNativeIOSBottomTabs: false,
  });
});
afterEach(() => client.clear());

test('没登录时「关注」说明要登录，并能直接去登录', async () => {
  await openFollowing(null);
  await fireEvent.press(await screen.findByText('去登录'));
  expect(mockPush).toHaveBeenCalledWith('/login');
  expect(screen.queryByText(/暂无内容/)).toBeNull();
});

test('登录了但关注里没有内容时，仍然是「暂无内容」', async () => {
  await openFollowing('z_c0=synthetic');
  await waitFor(() => expect(screen.getByText(/暂无内容/)).toBeTruthy());
  expect(screen.queryByText('去登录')).toBeNull();
});
