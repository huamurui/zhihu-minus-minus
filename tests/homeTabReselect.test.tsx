import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode, Ref } from 'react';
import HomeScreen from '../src/app/(tabs)/index';
import { useSettingsStore } from '../src/store/useSettingsStore';

const mockSetPage = jest.fn();
const mockRefresh = jest.fn();

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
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
    // 试用版的诊断代码才用到。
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
      setPage = mockSetPage;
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
jest.mock('../src/components/DailyList', () => ({
  DailyList: ({ ref }: { ref?: Ref<unknown> }) => {
    jest
      .requireActual<typeof import('react')>('react')
      .useImperativeHandle(ref, () => ({
        refresh: mockRefresh,
        scrollToTop: jest.fn(),
      }));
    return null;
  },
}));
jest.mock('../src/components/home/GlassTopNavigation', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    GlassTopNavigation: (props: { onTabPress: (index: number) => void }) => (
      <Text onPress={() => props.onTabPress(0)}>日报分区</Text>
    ),
  };
});
jest.mock('../src/app/(tabs)/profile', () => () => null);
jest.mock('../src/app/(tabs)/publish', () => () => null);

// 只留日报一个分区：0 日报，1 发布，2 我的。
beforeEach(async () => {
  mockSetPage.mockClear();
  mockRefresh.mockClear();
  useSettingsStore.setState({
    visibleTabs: ['daily', 'publish', 'profile'],
    defaultTab: 'daily',
    useNativeIOSBottomTabs: false,
  });
  await render(<HomeScreen />);
});

const press = (label: string) => fireEvent.press(screen.getByLabelText(label));
const arrive = (position: number) =>
  act(async () => {
    screen
      .getByTestId('pager')
      .props.onPageSelected({ nativeEvent: { position } });
  });

test.each([
  ['发布', 1],
  ['我的', 2],
])('连点两下「%s」停在这一页，不跳回首页', async (label, page) => {
  await press(label);
  await press(label);
  expect(mockSetPage.mock.calls).toEqual([[page]]);

  // 翻页结束后再点，也不动。
  await arrive(page);
  await press(label);
  expect(mockSetPage.mock.calls).toEqual([[page]]);
  expect(mockRefresh).not.toHaveBeenCalled();
});

test('在「我的」点「首页」回到首页，再点一次刷新', async () => {
  await press('我的');
  await arrive(2);
  await press('首页');
  expect(mockSetPage.mock.calls).toEqual([[2], [0]]);
  await press('首页');
  expect(mockSetPage).toHaveBeenCalledTimes(2);
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

test('再点一次当前分区仍然刷新', async () => {
  await fireEvent.press(screen.getByText('日报分区'));
  expect(mockSetPage).not.toHaveBeenCalled();
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});
