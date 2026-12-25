import { PaneReadingToggle } from '../src/features/adaptive-layout/PaneReadingToggle';
import {
  SelectedContentContext,
  selectedContentKey,
} from '../src/features/adaptive-layout/reading';
import 'react-native-gesture-handler/jestSetup';
import {
  notifyManager,
  QueryClient,
  QueryObserver,
} from '@tanstack/react-query';
import {
  Slot,
  Stack,
  useLocalSearchParams,
  useNavigation,
  usePreventRemove,
} from 'expo-router';
import type { NativeStackNavigationProp } from 'expo-router/native-stack';
import { HeaderShownContext } from 'expo-router/react-navigation';
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  testRouter,
  waitFor,
} from 'expo-router/testing-library';
import { memo, type ReactNode, useContext, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Dimensions,
  Keyboard,
  PixelRatio,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AdaptiveStack } from '../src/features/adaptive-layout/AdaptiveStack';
import {
  getListPaneWidth,
  getPaneFrames,
  getVisiblePanes,
  shouldUseTwoPanes,
} from '../src/features/adaptive-layout/layout';
import {
  useFixedHeaderEntryProgress,
  useIsTwoPaneLayout,
  usePaneDimensions,
  usePaneEntering,
  usePaneVisible,
} from '../src/features/adaptive-layout/PaneContext';
import * as titleTransition from '../src/features/adaptive-layout/TitleTransition';
import { usePaneRouter } from '../src/features/adaptive-layout/usePaneRouter';
import { useRefreshAction } from '../src/hooks/useRefreshAction';
import { useSettingsStore } from '../src/store/useSettingsStore';

jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  // The divider's native gesture lifecycle has its own controller tests.
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));

jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton:
    jest.requireActual<typeof import('react-native')>('react-native').Pressable,
}));

jest.mock('../src/components/Themed', () => ({
  useThemeColor: () => '#555555',
  useRuntimeThemeColors: () => ({
    background: '#fff',
    textSecondary: '#666',
    primary: '#08f',
    border: '#ccc',
  }),
}));

const mounts: Record<string, number> = {};
const cleanups: Record<string, number> = {};
let finishRefresh: (() => void) | undefined;
let profileProgress: Animated.Value | undefined;
const profileHeaderStates: boolean[] = [];
let streamProgress: Animated.Value | undefined;
const streamHeaderStates: boolean[] = [];
const confirmLeave = jest.fn();
function ProtectedPage() {
  usePreventRemove(true, confirmLeave);
  return <Text>编辑中</Text>;
}
let cardRenders = 0;
/** 列表里的卡片：点它打开页面，也按单双栏决定打开方式。 */
const Card = memo(function Card() {
  cardRenders += 1;
  useIsTwoPaneLayout();
  usePaneRouter();
  return null;
});
function Page({ name }: { name: string }) {
  const router = usePaneRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [draft, setDraft] = useState('');
  const [scroll, setScroll] = useState(0);
  const visible = usePaneVisible();
  const entering = usePaneEntering();
  const selection = useContext(SelectedContentContext);
  const entryProgress = useFixedHeaderEntryProgress();
  const headerShown = useContext(HeaderShownContext);
  if (name === 'user') {
    profileProgress = entryProgress;
    profileHeaderStates.push(headerShown);
  }
  if (name === 'stream') {
    streamProgress = entryProgress;
    streamHeaderStates.push(headerShown);
  }
  const { width } = usePaneDimensions();
  const identity = `${name}:${id ?? 'root'}`;
  useEffect(
    () => () => {
      cleanups[identity] = (cleanups[identity] ?? 0) + 1;
    },
    [identity],
  );
  const { refresh, refreshing } = useRefreshAction(
    () =>
      new Promise<void>((resolve) => {
        finishRefresh = resolve;
      }),
  );
  const [instance] = useState(
    () => (mounts[identity] = (mounts[identity] ?? 0) + 1),
  );
  const navigation =
    useNavigation<
      NativeStackNavigationProp<{ 'answer/[id]': { id: string } }>
    >();
  return (
    <View>
      <Stack.Screen
        options={{ headerShown: name === 'header', title: '详情标题' }}
      />
      <Text>{identity}</Text>
      {name === 'home' ? <Card /> : null}
      <PaneReadingToggle color="#123456" />
      <Text testID={`selection-${identity}`}>{selection ?? 'none'}</Text>
      <Text testID={`width-${identity}`}>{width}</Text>
      <Text testID={`visible-${identity}`}>{String(visible)}</Text>
      <Text testID={`entering-${identity}`}>{String(entering)}</Text>
      <TextInput
        testID={`draft-${identity}`}
        value={draft}
        onChangeText={setDraft}
      />
      <Text testID={`instance-${identity}`}>{instance}</Text>
      <ScrollView
        testID={`scroll-${identity}`}
        onScroll={(event) => setScroll(event.nativeEvent.contentOffset.y)}
      >
        <Text testID={`offset-${identity}`}>{scroll}</Text>
      </ScrollView>
      <Text onPress={() => navigation.setParams({ id: 'switched' })}>
        switch-{identity}
      </Text>
      <Text
        onPress={() =>
          navigation.dispatch({
            type: 'GO_BACK',
            target: navigation.getState().key,
          })
        }
      >
        delete-{identity}
      </Text>
      <Text
        onPress={() => {
          void refresh();
        }}
      >
        refresh-{identity}
      </Text>
      <Text testID={`refreshing-${identity}`}>{String(refreshing)}</Text>
      <Text onPress={() => router.push('/answer/a')}>open-a-{identity}</Text>
      <Text onPress={() => router.push('/answer/b')}>open-b-{identity}</Text>
      <Text onPress={() => router.push('/comments/a?type=answer')}>
        comments-{identity}
      </Text>
    </View>
  );
}

async function resize(width: number, height: number) {
  await act(() =>
    Dimensions.set({
      window: { width, height, scale: 1, fontScale: 1 },
      screen: { width, height, scale: 1, fontScale: 1 },
    }),
  );
}

async function setTwoPanes(enabled: boolean) {
  await act(() =>
    useSettingsStore
      .getState()
      .updateSettings({ largeScreenLayoutMode: enabled ? 'dual' : 'single' }),
  );
}

async function open(initialUrl = '/', defaultHeaders = false) {
  return renderRouter(
    {
      _layout: {
        default: () => (
          <GestureHandlerRootView style={{ flex: 1 }}>
            <AdaptiveStack screenOptions={{ headerShown: defaultHeaders }}>
              <AdaptiveStack.Screen name="(tabs)" options={{ title: '首页' }} />
              <AdaptiveStack.Screen
                name="user/[id]/index"
                options={{ headerShown: false }}
              />
              <AdaptiveStack.Screen
                name="user/[id]/stream"
                options={{ headerShown: false }}
              />
              <AdaptiveStack.Screen
                name="about"
                options={{
                  headerRight: () => (
                    <Text onPress={() => testRouter.back()}>关闭详情</Text>
                  ),
                }}
              />
            </AdaptiveStack>
          </GestureHandlerRootView>
        ),
        unstable_settings: { anchor: '(tabs)' },
      },
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/index': () => <Page name="home" />,
      'answer/[id]': () => <Page name="answer" />,
      'user/[id]/index': () => <Page name="user" />,
      'user/[id]/stream': () => <Page name="stream" />,
      'login/index': () => <Page name="login" />,
      'comments/[id]': () => <Page name="comments" />,
      'settings/index': () => <Page name="settings" />,
      'settings/appearance': () => <Page name="appearance" />,
      'video/[id]': () => <Page name="video" />,
      protected: ProtectedPage,
      'nested/_layout': () => <Stack />,
      'nested/index': () => <Text>nested index</Text>,
      'nested/details': () => <Text>nested details</Text>,
      about: () => <Page name="header" />,
    },
    { initialUrl },
  );
}

function appRoutes(result: Awaited<ReturnType<typeof open>>) {
  const state = result.getRouterState();
  return (
    state?.routes.find((route) => route.name === '__root')?.state?.routes ??
    state?.routes ??
    []
  );
}

beforeEach(async () => {
  // Exercise the adaptive host, which remains the Android single-pane path.
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.clearAllMocks();
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  for (const key of Object.keys(mounts)) delete mounts[key];
  for (const key of Object.keys(cleanups)) delete cleanups[key];
  finishRefresh = undefined;
  useSettingsStore.setState({
    largeScreenLayoutMode: 'dual',
    largeScreenListRatio: 1 / 3,
  });
  await resize(1200, 800);
});

afterEach(() => jest.restoreAllMocks());

test('layout projection keeps chronological history and never crosses a full-screen boundary', () => {
  const routes = [
    { key: 'home', name: '(tabs)' },
    { key: 'a', name: 'answer/[id]' },
    { key: 'u', name: 'user/[id]/index' },
    { key: 'b', name: 'answer/[id]' },
  ];
  expect(getVisiblePanes(routes, 3, true)).toEqual({
    listKey: 'u',
    detailKey: 'b',
    fullKey: undefined,
  });
  expect(getVisiblePanes(routes, 2, true)).toEqual({
    listKey: 'u',
    detailKey: undefined,
    fullKey: undefined,
  });
  expect(getVisiblePanes(routes, 3, false).fullKey).toBe('b');
  expect(
    getVisiblePanes([...routes, { key: 'login', name: 'login/index' }], 4, true)
      .fullKey,
  ).toBe('login');
  expect(
    getVisiblePanes([{ key: 'login', name: 'login/index' }, routes[1]], 1, true)
      .fullKey,
  ).toBe('a');
});

test('single-pane navigation animates both opening and returning to a mounted page', async () => {
  await setTwoPanes(false);
  const timing = jest.spyOn(Animated, 'timing');
  try {
    await open();
    timing.mockClear();
    await testRouter.push('/answer/a');
    expect(timing).toHaveBeenCalled();
    timing.mockClear();
    await testRouter.back('/');
    expect(timing).toHaveBeenCalled();
    expect(screen.getByTestId('instance-home:root').props.children).toBe(1);
  } finally {
    timing.mockRestore();
  }
});

const idleAnimation = {
  start: jest.fn(),
  stop: jest.fn(),
  reset: jest.fn(),
};
/** 等新页画完、打开动画真正开始。 */
const paint = () => act(() => jest.advanceTimersByTime(50));
const currentValue = (value: unknown) =>
  (value as { __getValue(): number }).__getValue();
const translateX = (key: string | undefined) =>
  (
    StyleSheet.flatten(
      screen.getByTestId(`adaptive-route-${key}-transition`, {
        includeHiddenElements: true,
      }).props.style,
    ).transform as { translateX?: number }[] | undefined
  )?.reduce((total, item) => total + (item.translateX ?? 0), 0);

test('Android opens a page by sliding it over the previous one, which moves with it', async () => {
  await setTwoPanes(false);
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue(idleAnimation);
  try {
    const result = await open();
    const homeKey = appRoutes(result)[0].key;
    timing.mockClear();
    await testRouter.push('/answer/a');
    const answerKey = appRoutes(result).at(-1)?.key;
    const entering = screen.getByTestId(
      `adaptive-route-${answerKey}-transition`,
    );
    const underneath = screen.getByTestId(`adaptive-route-${homeKey}`, {
      includeHiddenElements: true,
    });
    // Off screen on its first frame, and never see-through.
    expect(translateX(answerKey)).toBe(1200);
    expect(entering).toHaveStyle({ opacity: 1 });
    expect(underneath).toHaveStyle({ opacity: 1 });
    expect(underneath.props.pointerEvents).toBe('none');
    const [first, second] = timing.mock.calls.map(([, config]) => config);
    expect(timing).toHaveBeenCalledTimes(2);
    expect(first).toMatchObject({ toValue: 1, useNativeDriver: true });
    expect(second).toMatchObject({ toValue: 1, useNativeDriver: true });
    expect(first.duration).toBe(second.duration);
  } finally {
    timing.mockRestore();
  }
});

test('a page knows when its opening animation is over, so it can put off heavy work', async () => {
  await setTwoPanes(false);
  const start = jest.fn<void, [((result: { finished: boolean }) => void)?]>();
  const timing = jest
    .spyOn(Animated, 'timing')
    .mockReturnValue({ ...idleAnimation, start });
  const entering = (id: string) =>
    screen.getByTestId(`entering-${id}`, { includeHiddenElements: true }).props
      .children;
  try {
    await open();
    start.mockClear();
    await testRouter.push('/answer/a');
    expect(entering('answer:a')).toBe('true');
    // 新页画完那一帧才开始动，否则动画前半段会被跳过。
    expect(start).not.toHaveBeenCalled();
    await paint();
    expect(start).toHaveBeenCalledTimes(2);
    await act(() => {
      for (const [finished] of start.mock.calls) finished?.({ finished: true });
    });
    expect(entering('answer:a')).toBe('false');

    // 动画的结束回调没来（比如切到后台），也不能一直等下去。
    await testRouter.push('/answer/b');
    expect(entering('answer:b')).toBe('true');
    await act(() => jest.advanceTimersByTime(2000));
    expect(entering('answer:b')).toBe('false');
  } finally {
    timing.mockRestore();
  }
});

test('results that arrive while a page slides in are shown once it has stopped', async () => {
  await setTwoPanes(false);
  const start = jest.fn<void, [((result: { finished: boolean }) => void)?]>();
  const timing = jest
    .spyOn(Animated, 'timing')
    .mockReturnValue({ ...idleAnimation, start });
  const client = new QueryClient();
  const seen: unknown[] = [];
  // Subscribed the way useQuery does it.
  const stop = new QueryObserver(client, {
    queryKey: ['answer'],
    enabled: false,
  }).subscribe(notifyManager.batchCalls((result) => seen.push(result.data)));
  try {
    await open();
    start.mockClear();
    await testRouter.push('/answer/a');
    await paint();
    client.setQueryData(['answer'], '正文');
    await paint();
    expect(seen).toEqual([]);
    await act(() => {
      for (const [finished] of start.mock.calls) finished?.({ finished: true });
      jest.advanceTimersByTime(0);
    });
    expect(seen).toEqual(['正文']);
  } finally {
    stop();
    client.clear();
    timing.mockRestore();
  }
});

test('sliding pages stay on whole pixels, so their text is not drawn again for every offset', async () => {
  await setTwoPanes(false);
  const values: Animated.Value[] = [];
  const timing = jest.spyOn(Animated, 'timing').mockImplementation((value) => {
    values.push(value as Animated.Value);
    return idleAnimation;
  });
  try {
    const result = await open();
    const homeKey = appRoutes(result)[0].key;
    values.length = 0;
    await testRouter.push('/answer/a');
    const answerKey = appRoutes(result).at(-1)?.key;
    for (const at of [0.1234, 0.5011, 0.9876]) {
      await act(() => {
        for (const value of values) value.setValue(at);
      });
      const [page, under] = [answerKey, homeKey].map(
        (key) => (translateX(key) ?? 0) * PixelRatio.get(),
      );
      expect(page).toBeGreaterThan(0);
      expect(under).toBeLessThan(0);
      expect(page).toBeCloseTo(Math.round(page), 6);
      expect(under).toBeCloseTo(Math.round(under), 6);
    }
  } finally {
    timing.mockRestore();
  }
});

test('opening and leaving a page does not redraw the cards of the list under it', async () => {
  await setTwoPanes(false);
  await open();
  const before = cardRenders;
  expect(before).toBeGreaterThan(0);
  await testRouter.push('/answer/a');
  await paint();
  expect(
    screen.getByTestId('visible-home:root', { includeHiddenElements: true })
      .props.children,
  ).toBe('false');
  await testRouter.back();
  await paint();
  expect(cardRenders).toBe(before);
});

test('going back before the opening animation starts never starts it', async () => {
  await setTwoPanes(false);
  const timing = jest.spyOn(Animated, 'timing');
  const starts: number[] = [];
  timing.mockImplementation((_value, config) => ({
    ...idleAnimation,
    start: () => {
      starts.push(config.toValue as number);
    },
  }));
  try {
    const result = await open();
    starts.length = 0;
    await testRouter.push('/answer/a');
    await testRouter.back();
    await paint();
    expect(result.getPathname()).toBe('/');
    // 只有返回的动画：新页退场、下层页归位。
    expect(starts).toEqual([0, 0]);
  } finally {
    timing.mockRestore();
  }
});

test('Android returns by sliding the page out while the previous one moves back', async () => {
  await setTwoPanes(false);
  const timing = jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) => ({
      ...idleAnimation,
      start: (onEnd) => {
        (value as Animated.Value).setValue(config.toValue as number);
        onEnd?.({ finished: true });
      },
    }));
  try {
    const result = await open();
    const homeKey = appRoutes(result)[0].key;
    await testRouter.push('/answer/a');
    const answerKey = appRoutes(result).at(-1)?.key;
    await waitFor(() => expect(translateX(answerKey)).toBe(0));
    // Covered now, so it rests in place for the gestures that reveal it.
    expect(translateX(homeKey)).toBe(0);
    timing.mockReset().mockReturnValue(idleAnimation);
    await testRouter.back('/');
    const leaving = screen.getByTestId(`adaptive-route-${answerKey}`, {
      includeHiddenElements: true,
    });
    expect(leaving).toHaveStyle({ opacity: 1 });
    expect(leaving.props.pointerEvents).toBe('none');
    expect(timing).toHaveBeenCalledTimes(2);
    for (const [value, config] of timing.mock.calls) {
      expect(currentValue(value)).toBe(1);
      expect(config).toMatchObject({ toValue: 0, useNativeDriver: true });
    }
  } finally {
    timing.mockRestore();
  }
});

test('going back while a page is still opening continues from where it is', async () => {
  await setTwoPanes(false);
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue(idleAnimation);
  try {
    await open();
    await testRouter.push('/answer/a');
    timing.mockClear();
    await testRouter.back('/');
    expect(timing).toHaveBeenCalledTimes(2);
    // The opening animation never advanced, so nothing may jump to its end.
    for (const [value] of timing.mock.calls)
      expect(currentValue(value)).toBe(0);
  } finally {
    timing.mockRestore();
  }
});

test('replacing a page fades instead of sliding over an older one', async () => {
  await setTwoPanes(false);
  const result = await open();
  await testRouter.push('/answer/a');
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue(idleAnimation);
  try {
    await testRouter.replace('/settings');
    const settingsKey = appRoutes(result).at(-1)?.key;
    expect(
      screen.getByTestId(`adaptive-route-${settingsKey}-transition`),
    ).not.toHaveStyle({ opacity: 1 });
    expect(translateX(settingsKey) ?? 0).toBe(0);
    expect(timing).toHaveBeenCalledTimes(1);
  } finally {
    timing.mockRestore();
  }
});

test('titles fly only between panes, not over a sliding page', async () => {
  const provider = jest.spyOn(titleTransition, 'TitleTransitionProvider');
  await open();
  expect(provider.mock.lastCall?.[0].enabled).toBe(true);
  await setTwoPanes(false);
  expect(provider.mock.lastCall?.[0].enabled).toBe(false);
});

test('reduced-motion back navigation removes the exiting route immediately', async () => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(true);
  await setTwoPanes(false);
  const result = await open();
  await testRouter.push('/answer/a');
  const answerKey = appRoutes(result).at(-1)?.key;
  await act(async () => {});
  await testRouter.back('/');
  expect(
    screen.queryByTestId(`adaptive-route-${answerKey}`, {
      includeHiddenElements: true,
    }),
  ).toBeNull();
  expect(screen.getByText('home:root')).toBeVisible();
});

test('entering a full-screen page keeps both prior panes under the fade', async () => {
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
    reset: jest.fn(),
  });
  try {
    const result = await open();
    const listKey = appRoutes(result)[0].key;
    await fireEvent.press(screen.getByText('open-a-home:root'));
    const detailKey = appRoutes(result).at(-1)?.key;
    await testRouter.push('/settings');
    for (const key of [listKey, detailKey]) {
      const pane = screen.getByTestId(`adaptive-route-${key}`, {
        includeHiddenElements: true,
      });
      expect(pane).toHaveStyle({ opacity: 1 });
      expect(pane.props.pointerEvents).toBe('none');
    }
  } finally {
    timing.mockRestore();
  }
});

test('returning from comments keeps the answer opaque and hides older pages', async () => {
  await setTwoPanes(false);
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
    reset: jest.fn(),
  });
  try {
    const result = await open();
    await testRouter.push('/user/u');
    const profileKey = appRoutes(result).at(-1)?.key;
    await testRouter.push('/answer/a');
    const answerKey = appRoutes(result).at(-1)?.key;
    await testRouter.push('/comments/a?type=answer');
    const commentsKey = appRoutes(result).at(-1)?.key;
    timing.mockClear();
    await testRouter.back('/answer/a');
    const profile = screen.getByTestId(`adaptive-route-${profileKey}`, {
      includeHiddenElements: true,
    });
    const answer = screen.getByTestId(`adaptive-route-${answerKey}`);
    const answerTransition = screen.getByTestId(
      `adaptive-route-${answerKey}-transition`,
    );
    expect(profile).toHaveStyle({ opacity: 0 });
    expect(answer).toHaveStyle({ opacity: 1 });
    expect(answerTransition).toHaveStyle({ opacity: 1 });
    const comments = screen.getByTestId(`adaptive-route-${commentsKey}`, {
      includeHiddenElements: true,
    });
    expect(comments.props.pointerEvents).toBe('none');
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 0, useNativeDriver: true }),
    );
    expect(screen.getByText('answer:a')).toBeVisible();
  } finally {
    timing.mockRestore();
  }
});

test('closing a detail does not fade the list pane or leave it partly transparent', async () => {
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
    reset: jest.fn(),
  });
  try {
    const result = await open();
    const listKey = appRoutes(result)[0].key;
    await fireEvent.press(screen.getByText('open-a-home:root'));
    await testRouter.back('/');
    expect(screen.getByTestId(`adaptive-route-${listKey}`)).toHaveStyle({
      opacity: 1,
    });
  } finally {
    timing.mockRestore();
  }
});

test('opening a profile on the web does not move or scale the whole page', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  await setTwoPanes(false);
  const timing = jest.spyOn(Animated, 'timing');
  try {
    const result = await open();
    timing.mockClear();
    await testRouter.push('/user/u');
    const key = appRoutes(result).at(-1)?.key;
    expect(key).toBeDefined();
    const profile = screen.getByTestId(`adaptive-route-${key}-transition`);
    expect(StyleSheet.flatten(profile.props.style).transform).toBeUndefined();
    expect(profileProgress).toBeDefined();
    expect(timing.mock.calls.some(([value]) => value === profileProgress)).toBe(
      true,
    );
  } finally {
    timing.mockRestore();
  }
});

test('recent publications on the web start without a default header and use the fixed-toolbar transition', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  await setTwoPanes(false);
  streamProgress = undefined;
  streamHeaderStates.length = 0;
  const timing = jest.spyOn(Animated, 'timing');
  try {
    const result = await open('/', true);
    await testRouter.push('/user/u/stream');
    const key = appRoutes(result).at(-1)?.key;
    const route = screen.getByTestId(`adaptive-route-${key}-transition`);
    expect(streamHeaderStates.length).toBeGreaterThan(0);
    expect(streamHeaderStates.every((shown) => !shown)).toBe(true);
    expect(StyleSheet.flatten(route.props.style).transform).toBeUndefined();
    expect(streamProgress).toBeDefined();
    expect(timing.mock.calls.some(([value]) => value === streamProgress)).toBe(
      true,
    );
  } finally {
    timing.mockRestore();
  }
});

test('profile never receives a default header even on its first render', async () => {
  await setTwoPanes(false);
  profileHeaderStates.length = 0;
  await open('/', true);
  await testRouter.push('/user/u');
  expect(profileHeaderStates.length).toBeGreaterThan(0);
  expect(profileHeaderStates.every((shown) => !shown)).toBe(true);
});

test('rotation preserves route keys, draft state and full back order across both panes', async () => {
  const result = await open();
  await testRouter.push('/answer/a');
  await fireEvent.changeText(screen.getByTestId('draft-answer:a'), 'reading a');
  await fireEvent.scroll(screen.getByTestId('scroll-answer:a'), {
    nativeEvent: { contentOffset: { x: 0, y: 1234 } },
  });
  await testRouter.push('/user/u');
  expect(screen.queryByText('answer:a')).toBeNull();
  expect(screen.getByText('user:u')).toBeVisible();
  await testRouter.push('/answer/b');
  await fireEvent.changeText(screen.getByTestId('draft-answer:b'), 'reading b');
  const keys = appRoutes(result).map((route) => route.key);
  await resize(800, 1200);
  expect(screen.getByTestId('draft-answer:b').props.value).toBe('reading b');
  expect(screen.getByText('user:u')).toBeVisible();
  expect(appRoutes(result).map((route) => route.key)).toEqual(keys);
  await resize(1200, 800);
  expect(screen.getByText('user:u')).toBeVisible();
  expect(screen.getByTestId('draft-answer:b').props.value).toBe('reading b');
  await testRouter.back('/user/u');
  await testRouter.back('/answer/a');
  expect(screen.getByTestId('draft-answer:a').props.value).toBe('reading a');
  expect(screen.getByTestId('offset-answer:a').props.children).toBe(1234);
  expect(screen.getByTestId('instance-answer:a').props.children).toBe(1);
  expect(cleanups['answer:a']).toBeUndefined();
  await testRouter.back();
  expect(result.getPathname()).toBe('/');
  expect(screen.getByText('home:root')).toBeVisible();
});

test('a covered pane keeps its effects and geometry and completes an in-flight refresh', async () => {
  await open();
  const width = screen.getByTestId('width-home:root').props.children;
  await fireEvent.press(screen.getByText('refresh-home:root'));
  expect(screen.getByTestId('refreshing-home:root').props.children).toBe(
    'true',
  );
  await testRouter.push('/answer/a');
  await setTwoPanes(false);
  await resize(800, 1200);
  expect(
    screen.getByTestId('width-home:root', { includeHiddenElements: true }).props
      .children,
  ).toBe(width);
  await act(() => finishRefresh?.());
  await resize(1200, 800);
  await setTwoPanes(true);
  expect(screen.getByTestId('refreshing-home:root').props.children).toBe(
    'false',
  );
  expect(cleanups['home:root']).toBeUndefined();
});

test('a pending deletion removes its own detail and preserves the newer list', async () => {
  const result = await open();
  await testRouter.push('/answer/a');
  const finishDelete = screen.getByText('delete-answer:a').props.onPress;
  await testRouter.push('/user/u');
  const userKey = appRoutes(result).at(-1)?.key;
  await act(() => finishDelete());
  expect(result.getPathname()).toBe('/user/u');
  expect(appRoutes(result).at(-1)?.key).toBe(userKey);
  expect(
    screen.queryByText('answer:a', { includeHiddenElements: true }),
  ).toBeNull();
  await testRouter.back('/');
});

test.each([false, true])(
  'ordinary system Back consumes just one entry and leaves the root unhandled (dual panes %s)',
  async (dual) => {
    const listener = jest.spyOn(BackHandler, 'addEventListener');
    try {
      await setTwoPanes(dual);
      const result = await open();
      const onBack = listener.mock.calls.find(
        ([event]) => event === 'hardwareBackPress',
      )?.[1];
      expect(onBack).toBeDefined();
      await testRouter.push('/answer/a');
      await paint();
      await testRouter.push('/user/u');
      await paint();
      await resize(800, 1200);
      await act(() => {
        expect(onBack?.({ type: 'hardwareBackPress', timeStamp: 1 })).toBe(
          true,
        );
      });
      expect(result.getPathname()).toBe('/answer/a');
      await resize(1200, 800);
      await act(() => {
        expect(onBack?.({ type: 'hardwareBackPress', timeStamp: 1 })).toBe(
          true,
        );
      });
      expect(result.getPathname()).toBe('/');
      await act(() => {
        expect(onBack?.({ type: 'hardwareBackPress', timeStamp: 1 })).toBe(
          false,
        );
      });
    } finally {
      listener.mockRestore();
    }
  },
);

test('protected editors and nested navigators retain their standard Back handling', async () => {
  const hardwareBack = jest.spyOn(BackHandler, 'addEventListener');
  await setTwoPanes(false);
  const result = await open('/answer/a');
  await testRouter.push('/protected');
  const handler = hardwareBack.mock.calls.find(
    ([event]) => event === 'hardwareBackPress',
  )?.[1];
  await act(() => {
    expect(handler?.({ type: 'hardwareBackPress', timeStamp: 1 })).toBe(true);
  });
  expect(confirmLeave).toHaveBeenCalledTimes(1);
  expect(result.getPathname()).toBe('/protected');
  await testRouter.push('/nested');
  await testRouter.push('/nested/details');
  await testRouter.back('/nested');
});

test('starting with panes disabled, resizing and changing preferences retain the same page', async () => {
  await resize(800, 1200);
  await setTwoPanes(false);
  const result = await open('/answer/a');
  await fireEvent.changeText(screen.getByTestId('draft-answer:a'), 'saved');
  const keys = appRoutes(result).map((route) => route.key);
  await resize(1200, 800);
  expect(screen.queryByTestId('adaptive-divider')).toBeNull();
  await setTwoPanes(true);
  const previousWidth = screen.getByTestId('width-answer:a').props.children;
  await fireEvent(
    screen.getByTestId('adaptive-divider'),
    'accessibilityAction',
    { nativeEvent: { actionName: 'increment' } },
  );
  expect(screen.getByTestId('width-answer:a').props.children).toBeLessThan(
    previousWidth,
  );
  expect(useSettingsStore.getState().largeScreenListRatio).toBeGreaterThan(
    1 / 3,
  );
  await act(() =>
    useSettingsStore
      .getState()
      .updateSettings({ largeScreenLayoutMode: 'single' }),
  );
  expect(screen.getByTestId('draft-answer:a').props.value).toBe('saved');
  expect(appRoutes(result).map((route) => route.key)).toEqual(keys);
  await act(() =>
    useSettingsStore
      .getState()
      .updateSettings({ largeScreenLayoutMode: 'dual' }),
  );
  expect(screen.getByTestId('draft-answer:a').props.value).toBe('saved');
  await testRouter.back();
  expect(result.getPathname()).toBe('/');
});

test('late detail parameter updates target their own route and full-screen back restores the current selection', async () => {
  const result = await open();
  await testRouter.push('/answer/a');
  const finishSwitch = screen.getByText('switch-answer:a').props.onPress;
  await testRouter.push('/user/u');
  await act(() => finishSwitch());
  expect(result.getPathname()).toBe('/user/u');
  expect(
    appRoutes(result).find((route) => route.name === 'answer/[id]')?.params,
  ).toMatchObject({ id: 'switched' });
  await testRouter.push('/login');
  expect(screen.queryByText('user:u')).toBeNull();
  await testRouter.back('/user/u');
  expect(screen.getByText('user:u')).toBeVisible();
  expect(screen.queryByText('answer:switched')).toBeNull();
  await testRouter.back('/answer/switched');
  expect(screen.getByText('answer:switched')).toBeVisible();
});

test('hiding the pane with input focus dismisses its keyboard without clearing the draft', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  try {
    const result = await open();
    const homeKey = appRoutes(result)[0].key;
    await fireEvent.changeText(
      screen.getByTestId('draft-home:root'),
      'search draft',
    );
    await fireEvent(
      screen.getByTestId(`adaptive-route-${homeKey}`),
      'focusCapture',
    );
    await testRouter.push('/answer/a');
    expect(dismiss).not.toHaveBeenCalled();
    await resize(800, 1200);
    expect(dismiss).not.toHaveBeenCalled();
    await setTwoPanes(false);
    expect(dismiss).toHaveBeenCalledTimes(1);
    await resize(1200, 800);
    await setTwoPanes(true);
    expect(screen.getByTestId('draft-home:root').props.value).toBe(
      'search draft',
    );
  } finally {
    dismiss.mockRestore();
  }
});

test('the adaptive header keeps its back button usable after rotating a full-screen route', async () => {
  const result = await open();
  await testRouter.push('/about');
  expect(screen.getByText('详情标题')).toBeVisible();
  await resize(800, 1200);
  await fireEvent.press(screen.getByLabelText('返回'));
  await waitFor(() => expect(result.getPathname()).toBe('/'));
});

test('the adaptive navigator applies controls declared on root Stack.Screen options', async () => {
  const result = await open();
  await testRouter.push('/about');
  await fireEvent.press(screen.getByText('关闭详情'));
  await waitFor(() => expect(result.getPathname()).toBe('/'));
});

test.each([
  [320, 700],
  [390, 844],
  [700, 390],
  [800, 1200],
  [1200, 800],
])(
  'forced layout choices apply at %s by %s without remounting pages',
  async (width, height) => {
    await resize(width, height);
    const result = await open();
    await fireEvent.changeText(screen.getByTestId('draft-home:root'), 'filter');
    await fireEvent.press(screen.getByText('open-a-home:root'));
    await fireEvent.changeText(screen.getByTestId('draft-answer:a'), 'saved');
    const keys = appRoutes(result).map((route) => route.key);
    expect(screen.getByTestId('adaptive-divider')).toBeVisible();
    const detailWidth = screen.getByTestId('width-answer:a').props.children;
    expect(detailWidth).toBeGreaterThan(0);
    expect(detailWidth).toBeLessThan(width);
    await fireEvent(
      screen.getByTestId('adaptive-divider'),
      'accessibilityAction',
      {
        nativeEvent: { actionName: 'increment' },
      },
    );
    expect(screen.getByTestId('width-answer:a').props.children).toBeLessThan(
      detailWidth,
    );
    await resize(height, width);
    expect(screen.getByTestId('adaptive-divider')).toBeVisible();
    await setTwoPanes(false);
    expect(screen.queryByTestId('adaptive-divider')).toBeNull();
    expect(screen.queryByText('home:root')).toBeNull();
    expect(screen.getByTestId('width-answer:a').props.children).toBe(height);
    await resize(width, height);
    expect(screen.queryByTestId('adaptive-divider')).toBeNull();
    await setTwoPanes(true);
    expect(screen.getByTestId('adaptive-divider')).toBeVisible();
    expect(screen.getByTestId('draft-home:root').props.value).toBe('filter');
    expect(screen.getByTestId('draft-answer:a').props.value).toBe('saved');
    expect(appRoutes(result).map((route) => route.key)).toEqual(keys);
    expect(mounts['answer:a']).toBe(1);
    expect(cleanups['answer:a']).toBeUndefined();
    await testRouter.back('/');
  },
);

test('turning an iPhone for a full-screen video keeps the playing page', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  useSettingsStore.setState({ largeScreenLayoutMode: 'auto' });
  await resize(390, 844);
  await open();
  await testRouter.push('/video/v');
  await fireEvent.changeText(screen.getByTestId('draft-video:v'), 'playing');
  await resize(956, 440);
  expect(screen.getByTestId('draft-video:v').props.value).toBe('playing');
  expect(cleanups['video:v']).toBeUndefined();
  await resize(390, 844);
  expect(screen.getByTestId('draft-video:v').props.value).toBe('playing');

  // Any other page still gets two panes on a wide screen.
  await resize(956, 440);
  await testRouter.back('/');
  expect(screen.getByTestId('adaptive-divider')).toBeVisible();
});

test('automatic layout follows available window width without resetting the selection or drafts', async () => {
  useSettingsStore.setState({ largeScreenLayoutMode: 'auto' });
  await resize(1200, 800);
  const result = await open();
  expect(screen.getByTestId('adaptive-empty-detail')).toBeVisible();
  await fireEvent.press(screen.getByText('open-a-home:root'));
  await fireEvent.changeText(screen.getByTestId('draft-answer:a'), 'saved');
  const keys = appRoutes(result).map((route) => route.key);

  await resize(600, 800);
  expect(screen.queryByTestId('adaptive-divider')).toBeNull();
  expect(screen.getByTestId('draft-answer:a').props.value).toBe('saved');
  await resize(1200, 800);
  expect(screen.getByTestId('adaptive-divider')).toBeVisible();
  expect(screen.getByTestId('draft-answer:a').props.value).toBe('saved');
  expect(appRoutes(result).map((route) => route.key)).toEqual(keys);
});

test.each([320, 390, 700, 1200])(
  'both panes remain within width %s at every divider limit',
  (width) => {
    const widths = [-1, 1 / 3, 0.45, 1, Number.NaN].map((ratio) =>
      getListPaneWidth(width, ratio),
    );
    for (const listWidth of widths) {
      expect(listWidth).toBeGreaterThan(0);
      expect(width - 16 - listWidth).toBeGreaterThan(0);
    }
    expect(widths[3]).toBeGreaterThan(widths[0]);
  },
);

test.each([
  [390, 844],
  [1200, 800],
])(
  'settings remain full screen at %s by %s and returning restores the selected detail',
  async (width, height) => {
    await resize(width, height);
    const result = await open();
    await fireEvent.press(screen.getByText('open-a-home:root'));
    const keys = appRoutes(result).map((route) => route.key);
    await testRouter.push('/settings');
    expect(screen.getByTestId('width-settings:root').props.children).toBe(
      width,
    );
    expect(screen.queryByTestId('adaptive-divider')).toBeNull();
    await testRouter.push('/settings/appearance');
    expect(screen.getByTestId('width-appearance:root').props.children).toBe(
      width,
    );
    expect(screen.queryByText('answer:a')).toBeNull();
    await setTwoPanes(false);
    await testRouter.back('/settings');
    await testRouter.back('/answer/a?readingMode=detail');
    expect(screen.getByTestId('width-answer:a').props.children).toBe(width);
    await setTwoPanes(true);
    expect(screen.getByText('home:root')).toBeVisible();
    expect(screen.getByText('answer:a')).toBeVisible();
    expect(appRoutes(result).map((route) => route.key)).toEqual(keys);
  },
);

test('wide list selections replace the open detail, retain a reselected page, and close after nested back', async () => {
  const result = await open();
  await fireEvent.changeText(
    screen.getByTestId('draft-home:root'),
    'list filter',
  );
  await fireEvent.press(screen.getByText('open-a-home:root'));
  const firstKey = appRoutes(result).at(-1)?.key;
  expect(appRoutes(result).at(-1)?.params).toMatchObject({
    id: 'a',
    readingMode: 'detail',
  });
  await fireEvent.changeText(
    screen.getByTestId('draft-answer:a'),
    'answer draft',
  );
  await fireEvent.press(screen.getByText('open-a-home:root'));
  expect(appRoutes(result).at(-1)?.key).toBe(firstKey);
  expect(screen.getByTestId('draft-answer:a').props.value).toBe('answer draft');
  await fireEvent.press(screen.getByText('comments-answer:a'));
  expect(appRoutes(result)).toHaveLength(3);
  await fireEvent.press(screen.getByText('open-b-home:root'));
  expect(appRoutes(result)).toHaveLength(2);
  expect(screen.getByText('answer:b')).toBeVisible();
  expect(
    appRoutes(result).some((route) => route.name.startsWith('comments/')),
  ).toBe(false);
  const selectedKey = appRoutes(result).at(-1)?.key;
  await resize(800, 1200);
  await resize(1200, 800);
  expect(appRoutes(result).at(-1)?.key).toBe(selectedKey);
  await fireEvent.press(screen.getByText('comments-answer:b'));
  await testRouter.back('/answer/b?readingMode=detail');
  await testRouter.back('/');
  expect(screen.getByTestId('adaptive-empty-detail')).toBeVisible();
  expect(screen.getByTestId('draft-home:root').props.value).toBe('list filter');
});

test('双栏里连点同一个链接，只打开一个页面', async () => {
  const result = await open();
  await fireEvent.press(screen.getByText('open-a-home:root'));
  const link = screen.getByText('comments-answer:a');
  await fireEvent.press(link);
  await fireEvent.press(link);
  expect(appRoutes(result)).toHaveLength(3);
});

test('expanding a detail preserves route keys, offsets, list selection and the saved split', async () => {
  const result = await open();
  const saved = useSettingsStore.getState().largeScreenListRatio;
  expect(screen.queryByLabelText('展开阅读')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('draft-home:root'), '筛选');
  await fireEvent.press(screen.getByText('open-a-home:root'));
  await fireEvent.scroll(screen.getByTestId('scroll-answer:a'), {
    nativeEvent: { contentOffset: { y: 720, x: 0 } },
  });
  const keys = appRoutes(result).map((route) => route.key);
  const width = screen.getByTestId('width-answer:a').props.children;
  expect(screen.getByTestId('selection-home:root').props.children).toBe(
    'answers:a',
  );
  await fireEvent.press(screen.getByLabelText('展开阅读'));
  expect(screen.queryByText('home:root')).toBeNull();
  expect(screen.queryByTestId('adaptive-divider')).toBeNull();
  expect(screen.getByTestId('width-answer:a').props.children).toBeGreaterThan(
    width,
  );
  expect(screen.getByTestId('offset-answer:a').props.children).toBe(720);
  expect(appRoutes(result).map((route) => route.key)).toEqual(keys);
  await fireEvent.press(screen.getByLabelText('显示列表'));
  expect(screen.getByTestId('adaptive-divider')).toBeVisible();
  expect(screen.getByTestId('draft-home:root').props.value).toBe('筛选');
  expect(screen.getByTestId('width-answer:a').props.children).toBe(width);
  expect(screen.getByTestId('offset-answer:a').props.children).toBe(720);
  expect(useSettingsStore.getState().largeScreenListRatio).toBe(saved);
  expect(appRoutes(result).map((route) => route.key)).toEqual(keys);
  await fireEvent.press(screen.getByText('comments-answer:a'));
  expect(screen.getByTestId('selection-home:root').props.children).toBe(
    'answers:a',
  );
  await fireEvent.press(screen.getByText('open-b-home:root'));
  expect(screen.getByTestId('selection-home:root').props.children).toBe(
    'answers:b',
  );
  await fireEvent.press(screen.getByLabelText('展开阅读'));
  await testRouter.back();
  expect(screen.getByTestId('selection-home:root').props.children).toBe('none');
  expect(screen.getByTestId('adaptive-divider')).toBeVisible();
  expect(mounts['home:root']).toBe(1);
});

test('pane frames exclude outside system areas exactly once, including expanded reading', () => {
  const insets = { left: 59, right: 84 };
  for (const ratio of [0.2, 1 / 3, 0.6]) {
    const { list, detail } = getPaneFrames(1110, ratio, insets, false);
    expect(list.left).toBe(59);
    expect(list.width).toBeGreaterThanOrEqual(300);
    expect(detail.width).toBeGreaterThanOrEqual(420);
    expect(detail.left).toBe(list.left + list.width + 16);
    expect(detail.left + detail.width).toBeCloseTo(1110 - 84);
  }
  expect(getPaneFrames(1110, 0.4, insets, true).detail).toEqual({
    left: 59,
    width: 967,
  });
});

test('selection identities distinguish content types, guest previews and invalid input', () => {
  const route = { key: 'detail', name: 'guest/detail' };
  expect(
    selectedContentKey({ ...route, params: { item: 'invalid' } }),
  ).toBeUndefined();
  expect(
    selectedContentKey({
      ...route,
      params: { item: JSON.stringify({ type: 'articles', id: '42' }) },
    }),
  ).toBe('articles:42');
  expect(
    selectedContentKey({ ...route, name: 'pin/[id]', params: { id: 42 } }),
  ).toBe('pins:42');
  expect(
    selectedContentKey({
      ...route,
      name: 'comments/[id]',
      params: { id: '42', type: 'answer' },
    }),
  ).toBe('answers:42');
});

test('automatic layout checks room for both panes after side insets while manual mode stays available', () => {
  const cutout = { left: 59, right: 84 };
  expect(shouldUseTwoPanes('auto', 852, cutout)).toBe(false);
  expect(shouldUseTwoPanes('auto', 1024, cutout)).toBe(true);
  expect(shouldUseTwoPanes('dual', 852, cutout)).toBe(true);
  expect(shouldUseTwoPanes('single', 1024, cutout)).toBe(false);
});
