import { act, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import HomeScreen from '../src/app/(tabs)/index';
import { useSettingsStore } from '../src/store/useSettingsStore';

let mockFocused = true;
const mockProfileActive = jest.fn();

jest.mock('expo-router', () => ({
  useIsFocused: () => mockFocused,
  useNavigation: () => ({}),
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('../src/api/client', () => ({}));
jest.mock('../src/components/GuestBootstrap', () => ({
  GuestBootstrap: () => null,
}));
jest.mock('../src/features/rich-content', () => ({}));
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));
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
jest.mock('../src/app/(tabs)/profile', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return ({ isActive }: { isActive: boolean }) => {
    mockProfileActive(isActive);
    return <Text>我的页内容</Text>;
  };
});
jest.mock('../src/app/(tabs)/publish', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return () => <Text>发布页内容</Text>;
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  globalThis.requestIdleCallback = ((callback: () => void) =>
    setTimeout(callback, 0)) as unknown as typeof requestIdleCallback;
  globalThis.cancelIdleCallback = ((id: number) =>
    clearTimeout(id)) as typeof cancelIdleCallback;
  mockFocused = true;
  mockProfileActive.mockClear();
  useSettingsStore.setState({
    visibleTabs: ['daily', 'publish', 'profile'],
    defaultTab: 'daily',
    useNativeIOSBottomTabs: false,
  });
});
afterEach(() => jest.useRealTimers());

test('刚打开时只有首页，停一会儿后「发布」和「我的」已经提前准备好', async () => {
  await render(<HomeScreen />);
  await pass(1000);
  expect(screen.getByText('日报列表')).toBeTruthy();
  expect(screen.queryByText('发布页内容')).toBeNull();
  expect(screen.queryByText('我的页内容')).toBeNull();

  await pass(5000);
  expect(screen.getByText('发布页内容')).toBeTruthy();
  expect(screen.getByText('我的页内容')).toBeTruthy();
  // 只是备好，人还在首页。
  expect(mockProfileActive.mock.calls.flat()).not.toContain(true);
});

test('首页的其他分区不提前加载', async () => {
  useSettingsStore.setState({
    visibleTabs: ['daily', 'recommend', 'publish', 'profile'],
    defaultTab: 'publish',
  });
  await render(<HomeScreen />);
  await pass(6000);
  expect(screen.getByText('我的页内容')).toBeTruthy();
  expect(screen.queryByText('日报列表')).toBeNull();
});

test('首页被别的页面盖住时不准备，回到首页才开始', async () => {
  mockFocused = false;
  await render(<HomeScreen />);
  await pass(6000);
  expect(screen.queryByText('我的页内容')).toBeNull();

  mockFocused = true;
  await screen.rerender(<HomeScreen />);
  // 返回的动画放完才算回到首页。
  await pass(1000);
  await pass(6000);
  expect(screen.getByText('我的页内容')).toBeTruthy();
});
