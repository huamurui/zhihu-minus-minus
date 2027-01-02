import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import {
  AppState,
  type AppStateStatus,
  BackHandler,
  Dimensions,
  Platform,
  Text,
} from 'react-native';
import {
  getZhihuVideoPlayback,
  type ZhihuVideoDetail,
} from '../src/api/zhihu/video';
import VideoDetailScreen from '../src/app/video/[id]';
import { VideoPlayback } from '../src/features/video/VideoPlayback';
import { useIsImmersive } from '../src/hooks/useImmersiveScreen';
import { useSettingsStore } from '../src/store/useSettingsStore';

type MockPlayerStatus = 'idle' | 'loading' | 'readyToPlay' | 'error';
interface MockStatusEvent {
  status: MockPlayerStatus;
  error?: { message: string };
}
type MockListener = (event: never) => void;
interface MockPlayer {
  source: { uri: string; contentType: string };
  status: MockPlayerStatus;
  staysActiveInBackground: boolean;
  audioMixingMode: string;
  playing: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  timeUpdateEventInterval: number;
  scrubbingModeOptions: { scrubbingModeEnabled?: boolean };
  videoTrack: { size: { width: number; height: number } } | null;
  play: jest.Mock;
  pause: jest.Mock;
  replay: jest.Mock;
  release: jest.Mock;
  addListener: (name: string, listener: MockListener) => { remove: () => void };
  fire: (name: string, event: object) => void;
  emit: (event: MockStatusEvent) => void;
}

const mockPlayers: MockPlayer[] = [];
let mockFocused = true;
let mockParams: {
  id: string;
  source?: string;
  uri?: string;
  title?: string;
  cover?: string;
} = {
  id: '42',
  source: 'lens',
};
const mockWebView = jest.fn(() => null);

jest.mock('../src/api/zhihu/video', () => ({
  getZhihuVideoPlayback: jest.fn(),
}));
const mockBack = jest.fn();
const mockScreenOptions: { gestureEnabled?: boolean } = {};
jest.mock('expo-router', () => ({
  useIsFocused: () => mockFocused,
  useRouter: () => ({ back: mockBack }),
  Stack: {
    Screen: ({ options }: { options: object }) => {
      Object.assign(mockScreenOptions, options);
      return null;
    },
  },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../src/store/useAuthStore', () => ({
  getAuthSessionVersion: () => 1,
  useAuthStore: (selector: () => unknown) => selector(),
}));
jest.mock('../src/components/Themed', () => {
  const native = jest.requireActual('react-native');
  return {
    Text: native.Text,
    View: native.View,
    useThemeColor: () => '#345678',
  };
});
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('react-native-webview', () => ({
  __esModule: true,
  default: () => mockWebView(),
  WebView: () => mockWebView(),
}));
jest.mock('expo-video', () => ({
  VideoView: jest.requireActual('react-native').View,
  useVideoPlayer: (
    source: { uri: string; contentType: string },
    setup: (mockInstance: MockPlayer) => void,
  ) => {
    const React = jest.requireActual<typeof import('react')>('react');
    const [player] = React.useState(() => {
      const listeners = new Map<string, Set<MockListener>>();
      const setPlaying = (isPlaying: boolean) => {
        if (instance.playing === isPlaying) return;
        instance.playing = isPlaying;
        instance.fire('playingChange', { isPlaying });
      };
      const instance: MockPlayer = {
        source,
        status: 'readyToPlay',
        staysActiveInBackground: true,
        audioMixingMode: 'auto',
        playing: false,
        currentTime: 0,
        duration: 100,
        playbackRate: 1,
        timeUpdateEventInterval: 0,
        scrubbingModeOptions: {},
        videoTrack: null,
        play: jest.fn(() => setPlaying(true)),
        pause: jest.fn(() => setPlaying(false)),
        replay: jest.fn(() => {
          instance.currentTime = 0;
          setPlaying(true);
        }),
        release: jest.fn(),
        addListener: (name, listener) => {
          const named = listeners.get(name) ?? new Set();
          listeners.set(name, named.add(listener));
          return { remove: () => named.delete(listener) };
        },
        fire: (name, event) => {
          for (const listener of listeners.get(name) ?? [])
            listener(event as never);
        },
        emit: (event) => {
          instance.status = event.status;
          instance.fire('statusChange', event);
        },
      };
      mockPlayers.push(instance);
      setup(instance);
      return instance;
    });
    React.useEffect(() => () => player.release(), [player]);
    return player;
  },
}));
jest.mock('expo', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const useEventListener = (
    player: MockPlayer,
    name: string,
    listener: MockListener,
  ) => {
    const latest = React.useRef(listener);
    latest.current = listener;
    React.useEffect(() => {
      const subscription = player.addListener(name, (event) =>
        latest.current(event),
      );
      return () => subscription.remove();
    }, [player, name]);
  };
  return {
    ...jest.requireActual('expo'),
    useEventListener,
    useEvent: (player: MockPlayer, name: string, initial: object) => {
      const [event, setEvent] = React.useState(initial);
      useEventListener(player, name, setEvent);
      return event;
    },
  };
});
jest.mock('react-native-reanimated', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const native = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: {
      View: native.View,
      createAnimatedComponent: (component: unknown) => component,
    },
    useSharedValue: (value: unknown) => React.useRef({ value }).current,
    useAnimatedStyle: (compute: () => object) => compute(),
    withTiming: (value: unknown) => value,
    withRepeat: (value: unknown) => value,
    cancelAnimation: jest.fn(),
    Easing: { linear: jest.fn() },
  };
});
// 手势本身由原生识别，这里只留下回调，测试里直接触发。
const mockGestures = new Map<
  string,
  Record<string, (event: object, success?: boolean) => void>
>();
jest.mock('react-native-gesture-handler', () => {
  const native = jest.requireActual('react-native');
  const build = () => {
    const handlers: Record<string, (event: object) => void> = {};
    const chain: Record<string, (argument: never) => unknown> = {};
    const gesture: object = new Proxy(chain, {
      get: (_target, name: string) => (argument: never) => {
        if (name === 'withTestId') mockGestures.set(argument, handlers);
        else if (/^on[A-Z]/.test(name) || name === 'runOnJS')
          handlers[name] = argument;
        return gesture;
      },
    });
    return gesture;
  };
  return {
    Gesture: {
      Tap: build,
      Pan: build,
      LongPress: build,
      Exclusive: () => ({}),
      Race: () => ({}),
      Simultaneous: () => ({}),
    },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    GestureHandlerRootView: native.View,
    Pressable: native.Pressable,
  };
});
const mockInsets = { top: 24, right: 0, bottom: 16, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockInsets,
}));
jest.mock('expo-linear-gradient', () => ({
  LinearGradient: jest.requireActual('react-native').View,
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-screen-orientation', () => ({
  OrientationLock: { DEFAULT: 0, PORTRAIT_UP: 3, LANDSCAPE: 5 },
  lockAsync: jest.fn(() => Promise.resolve()),
}));
const mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

/** 整块屏幕；分屏时应用的窗口只占其中一部分。 */
const mockDisplay = { width: 390, height: 844, scale: 3, fontScale: 1 };
const rotate = (width: number, height: number) => {
  Object.assign(mockWindow, { width, height });
  Object.assign(mockDisplay, { width, height });
};

const appStateListeners = new Set<(state: AppStateStatus) => void>();
const initialAppState = AppState.currentState;
const mockedGetPlayback = jest.mocked(getZhihuVideoPlayback);
const firstUrl = 'https://example.com/first.mp4?version=synthetic';
const secondUrl = 'https://example.com/second.mp4?version=synthetic';

function detail(urls: string[]): ZhihuVideoDetail {
  return {
    id: '42',
    title: '合成视频',
    sources: urls.map((url) => ({
      url,
      format: 'mp4',
      quality: 'HD',
      playlist: 'playlist',
    })),
  };
}

async function screen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const host = await render(
    <QueryClientProvider client={client}>
      <VideoDetailScreen />
    </QueryClientProvider>,
  );
  return { host, client };
}

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.clearAllMocks();
  mockedGetPlayback.mockReset();
  mockPlayers.length = 0;
  mockFocused = true;
  mockParams = { id: '42', source: 'lens' };
  mockGestures.clear();
  rotate(390, 844);
  jest
    .spyOn(Dimensions, 'get')
    .mockImplementation((area) =>
      area === 'screen' ? mockDisplay : mockWindow,
    );
  useSettingsStore.getState().updateSettings({ lockPortrait: false });
  AppState.currentState = 'active';
  appStateListeners.clear();
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_type, listener) => {
      appStateListeners.add(listener);
      return { remove: () => appStateListeners.delete(listener) };
    });
});

afterEach(() => {
  jest.restoreAllMocks();
  AppState.currentState = initialAppState;
});

test('plays inline with our own controls instead of the system ones', async () => {
  const host = await render(
    <VideoPlayback
      sources={[{ url: firstUrl, format: 'mp4' }]}
      onRetry={jest.fn()}
      onBack={jest.fn()}
    />,
  );
  const view = host.getByTestId('native-video-player');
  expect(view.props.nativeControls).toBe(false);
  expect(view.props.playsInline).toBe(true);
  expect(host.getByLabelText('暂停')).toBeTruthy();
  expect(host.getByLabelText('播放进度')).toBeTruthy();
  expect(mockPlayers[0].source).toEqual({
    uri: firstUrl,
    contentType: 'progressive',
  });
  expect(mockPlayers[0].staysActiveInBackground).toBe(false);
  expect(mockPlayers[0].play).toHaveBeenCalledTimes(1);
  expect(mockWebView).not.toHaveBeenCalled();
  await host.unmount();
});

test('tries each rendition in order, releases failed players and shows fixed feedback after exhaustion', async () => {
  const retry = jest.fn();
  const host = await render(
    <VideoPlayback
      sources={[
        { url: firstUrl, format: 'mp4' },
        { url: secondUrl, format: 'hls' },
      ]}
      onRetry={retry}
      onBack={jest.fn()}
    />,
  );
  const first = mockPlayers[0];
  await act(() =>
    first.emit({ status: 'error', error: { message: `Failed ${firstUrl}` } }),
  );
  expect(mockPlayers.map(({ source }) => source.uri)).toEqual([
    firstUrl,
    secondUrl,
  ]);
  expect(first.release).toHaveBeenCalledTimes(1);
  expect(mockPlayers[1].source.contentType).toBe('hls');
  expect(host.getByTestId('native-video-player').props.player).toBe(
    mockPlayers[1],
  );

  await act(() =>
    mockPlayers[1].emit({
      status: 'error',
      error: { message: `Failed ${secondUrl}` },
    }),
  );
  expect(host.queryByTestId('native-video-player')).toBeNull();
  expect(host.getByText('视频播放失败')).toBeTruthy();
  expect(host.queryByText(/example\.com/)).toBeNull();
  expect(mockPlayers[1].release).toHaveBeenCalledTimes(1);
  await fireEvent.press(host.getByText('重新加载'));
  expect(retry).toHaveBeenCalledTimes(1);
  await host.unmount();
});

test('pauses when the page loses focus or the app enters the background and removes listeners', async () => {
  const sources = [{ url: firstUrl, format: 'mp4' }] as const;
  const retry = jest.fn();
  const host = await render(
    <VideoPlayback sources={sources} onRetry={retry} onBack={jest.fn()} />,
  );
  const player = mockPlayers[0];
  expect(player.pause).not.toHaveBeenCalled();

  mockFocused = false;
  await host.rerender(
    <VideoPlayback sources={sources} onRetry={retry} onBack={jest.fn()} />,
  );
  expect(player.pause).toHaveBeenCalledTimes(1);
  mockFocused = true;
  await host.rerender(
    <VideoPlayback sources={sources} onRetry={retry} onBack={jest.fn()} />,
  );
  await act(() => {
    AppState.currentState = 'background';
    for (const listener of appStateListeners) listener('background');
  });
  expect(player.pause).toHaveBeenCalledTimes(2);
  await host.unmount();
  expect(appStateListeners.size).toBe(0);
  expect(player.release).toHaveBeenCalledTimes(1);
});

test('API failure retry fetches new runtime resources and never displays raw errors', async () => {
  mockedGetPlayback
    .mockRejectedValueOnce(new Error(`Request failed for ${firstUrl}`))
    .mockResolvedValueOnce(detail([secondUrl]));
  const { host, client } = await screen();
  await waitFor(() => expect(host.getByText('视频信息加载失败')).toBeTruthy());
  expect(host.queryByText(/example\.com/)).toBeNull();
  await fireEvent.press(host.getByText('重新加载'));
  await waitFor(() =>
    expect(host.getByTestId('native-video-player')).toBeTruthy(),
  );
  expect(mockedGetPlayback).toHaveBeenCalledTimes(2);
  expect(mockedGetPlayback).toHaveBeenLastCalledWith('42', 'lens', {
    signal: expect.any(AbortSignal),
  });
  expect(mockPlayers[0].source.uri).toBe(secondUrl);
  await host.unmount();
  client.clear();
});

test('retry after all native renditions fail refreshes signed resources and restarts playback', async () => {
  mockedGetPlayback
    .mockResolvedValueOnce(detail([firstUrl]))
    .mockResolvedValueOnce(detail([secondUrl]));
  const { host, client } = await screen();
  await waitFor(() =>
    expect(host.getByTestId('native-video-player')).toBeTruthy(),
  );
  await act(() => mockPlayers[0].emit({ status: 'error' }));
  expect(host.getByText('视频播放失败')).toBeTruthy();
  await fireEvent.press(host.getByText('重新加载'));
  await waitFor(() => expect(mockPlayers[1]?.source.uri).toBe(secondUrl));
  expect(host.getByTestId('native-video-player').props.player).toBe(
    mockPlayers[1],
  );
  expect(mockedGetPlayback).toHaveBeenCalledTimes(2);
  await host.unmount();
  client.clear();
});

test.each([
  '',
  'not-a-url',
  'javascript:synthetic.mp4',
  'file:///synthetic.mp4',
  'https://www.zhihu.com/video/42',
  'https://user:password@example.com/synthetic.mp4',
])(
  'an invalid direct URL does not crash, create a player or request metadata: %s',
  async (uri) => {
    mockParams = { id: 'direct', source: 'direct', uri };
    const { host, client } = await screen();
    expect(host.getByText('无效的视频地址')).toBeTruthy();
    expect(mockedGetPlayback).not.toHaveBeenCalled();
    expect(mockPlayers).toHaveLength(0);
    await host.unmount();
    client.clear();
  },
);

test('a direct HLS resource uses native playback without requesting Lens metadata', async () => {
  mockParams = {
    id: 'direct',
    source: 'direct',
    uri: 'https://example.com/stream.m3u8?version=synthetic',
  };
  const { host, client } = await screen();
  expect(host.getByTestId('native-video-player')).toBeTruthy();
  expect(mockPlayers[0].source.contentType).toBe('hls');
  expect(mockedGetPlayback).not.toHaveBeenCalled();
  await host.unmount();
  client.clear();
});

test('changing a direct URI on the same screen resets an exhausted player', async () => {
  mockParams = { id: 'direct', source: 'direct', uri: firstUrl };
  const { host, client } = await screen();
  await act(() => mockPlayers[0].emit({ status: 'error' }));
  expect(host.getByText('视频播放失败')).toBeTruthy();

  mockParams = { id: 'direct', source: 'direct', uri: secondUrl };
  await host.rerender(
    <QueryClientProvider client={client}>
      <VideoDetailScreen />
    </QueryClientProvider>,
  );

  expect(host.queryByText('视频播放失败')).toBeNull();
  expect(host.getByTestId('native-video-player').props.player).toBe(
    mockPlayers[1],
  );
  expect(mockPlayers[1].source.uri).toBe(secondUrl);
  expect(mockedGetPlayback).not.toHaveBeenCalled();
  await host.unmount();
  client.clear();
});

describe('控制条', () => {
  const sources = [{ url: firstUrl, format: 'mp4' }] as const;
  const lock = jest.mocked(ScreenOrientation.lockAsync);
  const { OrientationLock } = ScreenOrientation;

  async function player(
    props: Partial<Parameters<typeof VideoPlayback>[0]> = {},
  ) {
    const host = await render(
      <VideoPlayback
        sources={sources}
        onRetry={jest.fn()}
        onBack={jest.fn()}
        {...props}
      />,
    );
    const video = mockPlayers[0];
    await act(() => video.fire('sourceLoad', { duration: 100 }));
    return { host, video };
  }
  const tick = (video: MockPlayer, currentTime: number) =>
    act(() => {
      video.currentTime = currentTime;
      video.fire('timeUpdate', { currentTime, bufferedPosition: currentTime });
    });
  const gesture = (id: string) => {
    const handlers = mockGestures.get(id);
    if (!handlers) throw new Error(`没有手势 ${id}`);
    return handlers;
  };
  const visible = (host: Awaited<ReturnType<typeof render>>) =>
    host.getByTestId('video-controls', { includeHiddenElements: true }).props
      .pointerEvents !== 'none';

  test('按钮暂停和继续，时间跟着走', async () => {
    const { host, video } = await player();
    await tick(video, 65.4);
    expect(host.getByText('1:05')).toBeTruthy();
    expect(host.getByText('1:40')).toBeTruthy();
    await fireEvent.press(host.getByLabelText('暂停'));
    expect(video.playing).toBe(false);
    await fireEvent.press(host.getByLabelText('播放'));
    expect(video.playing).toBe(true);
    await host.unmount();
  });

  test('播放时控制条自己收起，暂停时一直留着，点画面切换', async () => {
    jest.useFakeTimers();
    try {
      const { host, video } = await player();
      expect(visible(host)).toBe(true);
      await act(() => jest.advanceTimersByTime(4000));
      expect(visible(host)).toBe(false);
      await act(() => gesture('video-tap').onEnd({ x: 10 }, true));
      expect(visible(host)).toBe(true);
      await act(() => gesture('video-tap').onEnd({ x: 10 }, true));
      expect(visible(host)).toBe(false);
      await act(() => gesture('video-tap').onEnd({ x: 10 }, true));
      await act(() => video.pause());
      await act(() => jest.advanceTimersByTime(20000));
      expect(visible(host)).toBe(true);
      await host.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  test('双击左右两侧退、进 10 秒，不会超出头尾；双击中间暂停', async () => {
    const { host, video } = await player();
    await tick(video, 4);
    await act(() => gesture('video-double-tap').onEnd({ x: 10 }, true));
    expect(video.currentTime).toBe(0);
    // 连着双击时接着上一次的目标跳，不等播放器报新位置。
    for (const expected of [10, 20]) {
      await act(() => gesture('video-double-tap').onEnd({ x: 380 }, true));
      expect(video.currentTime).toBe(expected);
    }
    expect(host.getByText('+20 秒')).toBeTruthy();
    await act(() => gesture('video-double-tap').onEnd({ x: 195 }, true));
    expect(video.playing).toBe(false);
    await host.unmount();
  });

  test('拖进度条时先停住，松手才跳过去并继续播放', async () => {
    const { host, video } = await player();
    await tick(video, 10);
    await fireEvent(host.getByLabelText('播放进度'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 40 } },
    });
    await act(() => gesture('video-scrub').onStart({ x: 20 }));
    expect(video.playing).toBe(false);
    await act(() => gesture('video-scrub').onUpdate({ x: 150 }));
    expect(host.getAllByText('1:15').length).toBeGreaterThan(0);
    // 拖动途中播放器报来的旧位置不能把进度拉回去。
    await tick(video, 10);
    expect(host.getAllByText('1:15').length).toBeGreaterThan(0);
    await act(() => gesture('video-scrub').onFinalize({ x: 150 }));
    expect(video.currentTime).toBe(75);
    expect(video.playing).toBe(true);
    expect(video.scrubbingModeOptions.scrubbingModeEnabled).toBe(false);
    await host.unmount();
  });

  test('暂停着拖进度，松手后仍是暂停', async () => {
    const { host, video } = await player();
    await fireEvent.press(host.getByLabelText('暂停'));
    await fireEvent(host.getByLabelText('播放进度'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 40 } },
    });
    await act(() => gesture('video-scrub').onStart({ x: 20 }));
    await act(() => gesture('video-scrub').onFinalize({ x: 100 }));
    expect(video.currentTime).toBe(50);
    expect(video.playing).toBe(false);
    await host.unmount();
  });

  test('读屏可以按 10 秒调进度', async () => {
    const { host, video } = await player();
    await tick(video, 30);
    await fireEvent(host.getByLabelText('播放进度'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(video.currentTime).toBe(40);
    await host.unmount();
  });

  test('选倍速；长按临时两倍速，松手回到原来的速度', async () => {
    const { host, video } = await player();
    await fireEvent.press(host.getByLabelText('播放速度，现在 1 倍'));
    await fireEvent.press(host.getByLabelText('1.5 倍'));
    expect(video.playbackRate).toBe(1.5);
    expect(host.queryByLabelText('1.25 倍')).toBeNull();
    await act(() => gesture('video-hold').onStart({ x: 1 }));
    expect(video.playbackRate).toBe(2);
    expect(host.getByText('2 倍速播放中')).toBeTruthy();
    await act(() => gesture('video-hold').onFinalize({ x: 1 }));
    expect(video.playbackRate).toBe(1.5);
    expect(host.queryByText('2 倍速播放中')).toBeNull();
    await host.unmount();
  });

  test('iOS 使用原生控制条并保留返回和下载入口', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const onBack = jest.fn();
    const host = await render(
      <VideoPlayback
        sources={[{ url: firstUrl, format: 'mp4' }]}
        onRetry={jest.fn()}
        onBack={onBack}
        action={<Text>下载</Text>}
      />,
    );
    expect(host.getByTestId('native-video-player').props.nativeControls).toBe(
      true,
    );
    expect(host.queryByLabelText('播放进度')).toBeNull();
    expect(host.getByText('下载')).toBeTruthy();
    await fireEvent.press(host.getByLabelText('返回'));
    expect(onBack).toHaveBeenCalledTimes(1);
    await host.unmount();
  });

  test('播完显示重播，点了从头开始，控制条过一会儿才收起', async () => {
    const { host, video } = await player();
    await act(() => gesture('video-tap').onEnd({ x: 10 }, true));
    expect(visible(host)).toBe(false);
    await act(() => {
      video.playing = false;
      video.fire('playingChange', { isPlaying: false });
      video.fire('playToEnd', {});
      // 安卓播完后回到这个状态，不是在加载。
      video.emit({ status: 'idle' });
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    await fireEvent.press(host.getByLabelText('重播'));
    expect(video.replay).toHaveBeenCalledTimes(1);
    expect(visible(host)).toBe(true);
    expect(host.getByLabelText('暂停')).toBeTruthy();
    await host.unmount();
  });

  test('横的视频才有全屏按钮：点了转成横屏，返回先退出全屏，离开后按设置恢复', async () => {
    const back: Parameters<typeof BackHandler.addEventListener>[1][] = [];
    jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_name, handler) => {
        back.push(handler);
        return { remove: () => back.splice(back.indexOf(handler), 1) };
      });
    useSettingsStore.getState().updateSettings({ lockPortrait: true });
    const { host, video } = await player();
    expect(host.queryByLabelText('全屏')).toBeNull();
    await act(() =>
      video.fire('videoTrackChange', {
        videoTrack: { size: { width: 1080, height: 1920 } },
      }),
    );
    expect(host.queryByLabelText('全屏')).toBeNull();
    await act(() =>
      video.fire('videoTrackChange', {
        videoTrack: { size: { width: 1920, height: 1080 } },
      }),
    );
    lock.mockClear();
    await fireEvent.press(host.getByLabelText('全屏'));
    expect(lock).toHaveBeenLastCalledWith(OrientationLock.LANDSCAPE);
    rotate(844, 390);
    await host.rerender(
      <VideoPlayback
        sources={sources}
        onRetry={jest.fn()}
        onBack={jest.fn()}
      />,
    );
    expect(host.getByLabelText('退出全屏')).toBeTruthy();
    // 系统的返回手势不问页面，直接退回上一页，全屏时先关掉。
    expect(mockScreenOptions.gestureEnabled).toBe(false);
    expect(back.at(-1)?.({} as never)).toBe(true);
    expect(lock).toHaveBeenLastCalledWith(OrientationLock.PORTRAIT_UP);
    lock.mockClear();
    useSettingsStore.getState().updateSettings({ lockPortrait: false });
    await host.unmount();
    expect(lock).toHaveBeenLastCalledWith(OrientationLock.DEFAULT);
    expect(back).toHaveLength(0);
  });

  test('分屏时窗口虽然是横的，也不算全屏，返回直接离开', async () => {
    Object.assign(mockWindow, { width: 390, height: 280 });
    const onBack = jest.fn();
    const { host, video } = await player({ onBack });
    await act(() =>
      video.fire('videoTrackChange', {
        videoTrack: { size: { width: 1920, height: 1080 } },
      }),
    );
    expect(host.queryByLabelText('退出全屏')).toBeNull();
    // 分屏时系统不理会方向锁定，点了也没用。
    expect(host.queryByLabelText('全屏')).toBeNull();
    await fireEvent.press(host.getByLabelText('返回'));
    expect(onBack).toHaveBeenCalledTimes(1);
    await host.unmount();
  });

  test('全屏时被别的页面盖住，不再拦返回键，也不锁着方向', async () => {
    const back: unknown[] = [];
    jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_name, handler) => {
        back.push(handler);
        return { remove: () => back.splice(back.indexOf(handler), 1) };
      });
    const { host, video } = await player();
    await act(() =>
      video.fire('videoTrackChange', {
        videoTrack: { size: { width: 1920, height: 1080 } },
      }),
    );
    await fireEvent.press(host.getByLabelText('全屏'));
    const show = () =>
      host.rerender(
        <VideoPlayback
          sources={sources}
          onRetry={jest.fn()}
          onBack={jest.fn()}
        />,
      );
    rotate(844, 390);
    await show();
    expect(back).toHaveLength(1);
    mockFocused = false;
    await show();
    expect(back).toHaveLength(0);
    expect(lock).toHaveBeenLastCalledWith(OrientationLock.DEFAULT);
    await host.unmount();
  });

  test('没进过全屏就离开，不碰屏幕方向', async () => {
    const { host } = await player();
    await host.unmount();
    expect(lock).not.toHaveBeenCalled();
  });

  test.each(['android', 'ios'] as const)(
    '%s 第一帧出来之前显示封面，出来后撤掉',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os);
      const coverUrl = 'https://pic1.zhimg.com/cover.jpg';
      const { host } = await player({ coverUrl });
      expect(host.getByTestId('video-cover').props.source).toMatchObject({
        uri: coverUrl,
      });
      await act(() =>
        host.getByTestId('native-video-player').props.onFirstFrameRender(),
      );
      expect(host.queryByTestId('video-cover')).toBeNull();
      await host.unmount();
    },
  );
});

test('加载时就有封面、标题和返回', async () => {
  mockParams = {
    id: '42',
    source: 'lens',
    title: '合成标题',
    cover: 'https://pic1.zhimg.com/cover.jpg',
  };
  mockedGetPlayback.mockReturnValue(new Promise(() => undefined));
  const { host, client } = await screen();
  expect(host.getByTestId('video-cover').props.source).toMatchObject({
    uri: 'https://pic1.zhimg.com/cover.jpg',
  });
  expect(host.getByText('合成标题')).toBeTruthy();
  await fireEvent.press(host.getByLabelText('返回'));
  expect(mockBack).toHaveBeenCalledTimes(1);
  await host.unmount();
  client.clear();
});

test('播放页在前台时，全局的浅色淡出层让开，离开后恢复', async () => {
  mockedGetPlayback.mockReturnValue(new Promise(() => undefined));
  function Overlay() {
    return useIsImmersive() ? null : <Text>淡出层</Text>;
  }
  const client = new QueryClient();
  const page = (open: boolean) => (
    <QueryClientProvider client={client}>
      <Overlay />
      {open ? <VideoDetailScreen /> : null}
    </QueryClientProvider>
  );
  const host = await render(page(true));
  expect(host.queryByText('淡出层')).toBeNull();
  mockFocused = false;
  await host.rerender(page(true));
  expect(host.getByText('淡出层')).toBeTruthy();
  mockFocused = true;
  await host.rerender(page(true));
  expect(host.queryByText('淡出层')).toBeNull();
  await host.rerender(page(false));
  expect(host.getByText('淡出层')).toBeTruthy();
  await host.unmount();
  client.clear();
});
