import 'react-native-gesture-handler/jestSetup';
import { Slot, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  testRouter,
} from 'expo-router/testing-library';
import { type ReactNode, useState } from 'react';
import { Dimensions, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { SharedValue } from 'react-native-reanimated';
import { NativeHomeNavigation } from '../src/components/home/NativeHomeNavigation';
import {
  PROFILE_TRAILING_ACTION,
  ProfileStackActions,
} from '../src/components/navigation/ProfileStackActions';
import { StackHeaderRow } from '../src/components/navigation/StackHeaderRow';
import { AdaptiveStack } from '../src/features/adaptive-layout/AdaptiveStack';
import { NativeBackProvider } from '../src/features/adaptive-layout/NativeBackProvider';
import { useSettingsStore } from '../src/store/useSettingsStore';

jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));

// 滑动返回在 UI 线程运行，另有单元测试；这里只验证页面栈本身。
jest.mock('../src/features/adaptive-layout/EdgeSwipeBack', () => {
  const { Gesture } = jest.requireActual('react-native-gesture-handler');
  return {
    useEdgeSwipeBack: () => ({
      gesture: Gesture.Pan(),
      state: null,
      reset: () => {},
    }),
    EdgeSwipeProvider: ({ children }: { children: ReactNode }) => children,
    EdgeSwipeLayer: ({ children }: { children: ReactNode }) => children,
  };
});
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton:
    jest.requireActual<typeof import('react-native')>('react-native').Pressable,
}));
jest.mock('../src/components/home/GlassTopNavigation', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    GlassTopNavigation: () => <Text>首页分区</Text>,
    homeSectionsWidth: () => 220,
  };
});
jest.mock('../src/features/search/SearchContent', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SearchContent: ({ query }: { query: string }) => (
      <Text>正在搜索{query}</Text>
    ),
  };
});
jest.mock('../src/components/Themed', () => ({
  useThemeColor: () => '#fff',
  useRuntimeThemeColors: () => ({
    background: '#fff',
    textSecondary: '#666',
    primary: '#08f',
    border: '#ccc',
  }),
}));

jest.mock('../src/components/surfaces/FloatingSurface', () => ({
  ...jest.requireActual('../src/components/surfaces/FloatingSurface'),
  useIsLiquidGlassActive: () => true,
}));

const blocked = jest.fn();
function Answer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Text>answer {id}</Text>;
}
function Protected() {
  usePreventRemove(true, blocked);
  return <Text>protected</Text>;
}

function HistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <StackHeaderRow title={id} back={<Text>custom back</Text>}>
      <Text>header {id}</Text>
    </StackHeaderRow>
  );
}

async function open() {
  useSettingsStore.setState({ largeScreenLayoutMode: 'single' });
  return renderRouter({
    _layout: {
      default: () => (
        <GestureHandlerRootView style={{ flex: 1 }}>
          <AdaptiveStack
            screenLayout={({ route, children }) => (
              <NativeBackProvider routeKey={route.key}>
                {children}
              </NativeBackProvider>
            )}
            screenOptions={{ headerShown: false }}
          />
        </GestureHandlerRootView>
      ),
      unstable_settings: { anchor: '(tabs)' },
    },
    '(tabs)/_layout': () => <Slot />,
    '(tabs)/index': () => <Text>home</Text>,
    'answer/[id]': Answer,
    'history/[id]': HistoryScreen,
    protected: Protected,
  });
}

function routes(result: Awaited<ReturnType<typeof open>>) {
  const root = result.getRouterState();
  return (
    root?.routes.find((route) => route.name === '__root')?.state?.routes ??
    root?.routes ??
    []
  );
}

function nativeScreen(key: string) {
  const item = screen.container.queryAll(
    (node) => node.type === 'RNSScreen' && node.props.screenId === key,
  )[0];
  if (!item) throw new Error('Native screen not found');
  return item;
}

beforeEach(() => blocked.mockClear());

test('iOS single pane uses a native screen and a native dismissal updates the shared history', async () => {
  const result = await open();
  await testRouter.push('/answer/a');
  const key = routes(result).at(-1)?.key;
  if (!key) throw new Error('Missing answer route');
  const item = nativeScreen(key);
  expect(item.props.stackPresentation).toBe('push');
  expect(item.props.gestureEnabled).not.toBe(false);
  await fireEvent(item, 'dismissed', { nativeEvent: { dismissCount: 1 } });
  expect(routes(result).some((route) => route.key === key)).toBe(false);
  expect(screen.getByText('home')).toBeVisible();
});

test('iOS layout changes preserve route identities and back order while switching views', async () => {
  const result = await open();
  await testRouter.push('/answer/a');
  await testRouter.push('/answer/b');
  const before = routes(result).map(({ key, name, params }) => ({
    key,
    name,
    params,
  }));
  expect(nativeScreen(before.at(-1)?.key ?? '')).toBeTruthy();
  await act(() =>
    useSettingsStore
      .getState()
      .updateSettings({ largeScreenLayoutMode: 'dual' }),
  );
  expect(screen.getByTestId('adaptive-stack')).toBeVisible();
  expect(
    routes(result).map(({ key, name, params }) => ({ key, name, params })),
  ).toEqual(before);
  await act(() =>
    useSettingsStore
      .getState()
      .updateSettings({ largeScreenLayoutMode: 'single' }),
  );
  expect(nativeScreen(before.at(-1)?.key ?? '')).toBeTruthy();
  expect(
    routes(result).map(({ key, name, params }) => ({ key, name, params })),
  ).toEqual(before);
  await testRouter.back();
  expect(screen.getByText('answer a')).toBeVisible();
});

test('native dismissal respects removal prevention', async () => {
  const result = await open();
  await testRouter.push('/protected');
  const key = routes(result).at(-1)?.key;
  if (!key) throw new Error('Missing protected route');
  const item = nativeScreen(key);
  expect(item.props.preventNativeDismiss).toBe(true);
  await fireEvent(item, 'nativeDismissCancelled', {
    nativeEvent: { dismissCount: 1 },
  });
  expect(blocked).toHaveBeenCalledTimes(1);
  expect(screen.getByText('protected')).toBeVisible();
});

test('automatic iOS layout preserves the detail route across window size changes', async () => {
  const original = {
    window: Dimensions.get('window'),
    screen: Dimensions.get('screen'),
  };
  const resize = (width: number) => {
    const frame = { width, height: 800, scale: 1, fontScale: 1 };
    return act(() => Dimensions.set({ window: frame, screen: frame }));
  };
  try {
    await resize(600);
    const result = await open();
    await act(() =>
      useSettingsStore
        .getState()
        .updateSettings({ largeScreenLayoutMode: 'auto' }),
    );
    await testRouter.push('/answer/a');
    const key = routes(result).at(-1)?.key;
    if (!key) throw new Error('Missing detail route');
    expect(nativeScreen(key)).toBeTruthy();
    await resize(1100);
    expect(screen.getByTestId('adaptive-divider')).toBeVisible();
    expect(screen.getByText('answer a')).toBeVisible();
    expect(routes(result).at(-1)?.key).toBe(key);
    await resize(600);
    expect(nativeScreen(key)).toBeTruthy();
    await testRouter.back();
    expect(screen.getByText('home')).toBeVisible();
  } finally {
    await act(() => Dimensions.set(original));
  }
});

test('native back menu can pop multiple custom headers without leaving stale routes', async () => {
  const original = {
    window: Dimensions.get('window'),
    screen: Dimensions.get('screen'),
  };
  const frame = { width: 390, height: 844, scale: 3, fontScale: 1 };
  try {
    await act(() => Dimensions.set({ window: frame, screen: frame }));
    const result = await open();
    await testRouter.push('/answer/a');
    const before = routes(result).map((route) => route.key);
    await testRouter.push('/history/first');
    await testRouter.push('/history/second');
    const item = nativeScreen(routes(result).at(-1)?.key ?? '');
    expect(screen.queryByText('custom back')).toBeNull();
    const config = item.queryAll(
      (node) => node.type === 'RNSScreenStackHeaderConfig',
    )[0];
    expect(config?.props.title).toBe('second');
    expect(config?.props.hidden).not.toBe(true);
    expect(config?.props.disableBackButtonMenu).not.toBe(true);
    await fireEvent(item, 'dismissed', { nativeEvent: { dismissCount: 2 } });
    expect(routes(result).map((route) => route.key)).toEqual(before);
    expect(screen.getByText('answer a')).toBeVisible();
  } finally {
    await act(() => Dimensions.set(original));
  }
});

test('profile keeps parent navigation items during a push and clears them when switching tabs', async () => {
  useSettingsStore.setState({ largeScreenLayoutMode: 'single' });
  const accounts = jest.fn();
  const settings = jest.fn();
  const result = await renderRouter({
    _layout: () => <AdaptiveStack screenOptions={{ headerShown: false }} />,
    '(tabs)/_layout': () => (
      <NativeTabs>
        <NativeTabs.Trigger name="index" />
        <NativeTabs.Trigger name="profile" />
      </NativeTabs>
    ),
    '(tabs)/index': () => <Text>home</Text>,
    '(tabs)/profile': () => (
      <ProfileStackActions
        onOpenAccounts={accounts}
        onOpenSettings={settings}
      />
    ),
    collections: () => <Text>collections</Text>,
  });
  const key = routes(result)[0]?.key;
  if (!key) throw new Error('Missing tab route');
  const config = () =>
    nativeScreen(key).queryAll(
      (node) => node.type === 'RNSScreenStackHeaderConfig',
    )[0]?.props;
  await testRouter.navigate('/profile');
  expect(config()?.hidden).toBe(false);
  expect(config()?.headerRightBarButtonItems[0].identifier).toBe(
    PROFILE_TRAILING_ACTION,
  );
  expect(config()?.headerLeftBarButtonItems[0].accessibilityLabel).toBe(
    '切换账号',
  );
  const actions = config();
  for (const item of [
    actions.headerLeftBarButtonItems[0],
    actions.headerRightBarButtonItems[0],
  ]) {
    actions.onPressHeaderBarButtonItem({
      nativeEvent: { buttonId: item.buttonId },
    });
  }
  expect(accounts).toHaveBeenCalledTimes(1);
  expect(settings).toHaveBeenCalledTimes(1);
  await testRouter.push('/collections');
  expect(config()?.headerRightBarButtonItems[0].identifier).toBe(
    PROFILE_TRAILING_ACTION,
  );
  await testRouter.back();
  expect(config()?.hidden).toBe(false);
  await testRouter.navigate('/');
  expect(config()?.hidden).toBe(true);
});

const homeSections = {
  tabs: ['following', 'recommend', 'daily'],
  currentPage: 1,
  scrollX: { value: 1 } as SharedValue<number>,
  topInset: 16,
  insets: { top: 50, left: 0, right: 0, bottom: 34 },
  indicatorBgColor: '#eee',
  tintColor: '#08f',
  secondaryTextColor: '#888',
  textColor: '#111',
  onTabPress: jest.fn(),
};
function HomeWithSearch() {
  const [active, setActive] = useState(false);
  return (
    <NativeHomeNavigation
      sections={homeSections}
      active={active}
      setActive={setActive}
      width={390}
    />
  );
}

test('home search and profile exchange parent bar controls when switching native tabs', async () => {
  useSettingsStore.setState({ largeScreenLayoutMode: 'single' });
  const result = await renderRouter({
    _layout: () => <AdaptiveStack screenOptions={{ headerShown: false }} />,
    '(tabs)/_layout': () => (
      <NativeTabs>
        <NativeTabs.Trigger name="index" />
        <NativeTabs.Trigger name="profile" />
      </NativeTabs>
    ),
    '(tabs)/index': HomeWithSearch,
    '(tabs)/profile': () => (
      <ProfileStackActions
        onOpenAccounts={jest.fn()}
        onOpenSettings={jest.fn()}
      />
    ),
  });
  const key = routes(result)[0]?.key;
  if (!key) throw new Error('Missing tab route');
  const bar = () =>
    nativeScreen(key).queryAll((node) => node.type === 'RNSSearchBar')[0];
  expect(screen.getByText('首页分区')).toBeTruthy();
  expect(bar()?.props.placement).toBe('integratedButton');
  await fireEvent(bar(), 'searchFocus', { nativeEvent: {} });
  await fireEvent(bar(), 'changeText', { nativeEvent: { text: '测试' } });
  expect(screen.getByText('正在搜索测试')).toBeTruthy();
  await testRouter.navigate('/profile');
  expect(bar()).toBeUndefined();
  await testRouter.navigate('/');
  expect(screen.getByText('首页分区')).toBeTruthy();
  expect(screen.queryByText('正在搜索测试')).toBeNull();
  expect(bar()?.props.placement).toBe('integratedButton');
});
