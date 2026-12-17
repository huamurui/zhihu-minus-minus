import { act, fireEvent, render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import type { WebViewProps } from 'react-native-webview';
import ZhihuWebScreen from '../src/app/settings/zhihu-web';

let mockVersion = 1;
const mockSync = jest.fn<Promise<void>, []>();
const mockFinish = jest.fn();
const mockInject = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({
      options,
    }: {
      options: { headerRight: () => React.ReactNode };
    }) => options.headerRight(),
  },
  useFocusEffect: (callback: () => void) => {
    jest.requireActual('react').useEffect(callback, [callback]);
  },
}));
jest.mock('react-native-webview', () => ({
  WebView: ({ ref, ...props }: WebViewProps & { ref: React.Ref<unknown> }) => {
    const React = jest.requireActual('react');
    React.useImperativeHandle(ref, () => ({
      goBack: mockBack,
      injectJavaScript: mockInject,
    }));
    return React.createElement(jest.requireActual('react-native').View, props);
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('../src/store/useAuthStore', () => ({
  getAuthSessionVersion: () => mockVersion,
  useAuthStore: Object.assign((selector: () => unknown) => selector(), {
    getState: () => ({ cookies: null }),
  }),
}));
jest.mock('../src/utils/authSession', () => ({
  syncNativeSessionCookies: () => mockSync(),
  beginNativeLoginFlow: jest.fn(),
  finishNativeLoginFlow: () => mockFinish(),
}));
jest.mock('@expo/vector-icons/Ionicons', () => 'Icon');
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/Themed', () => ({
  Text: jest.requireActual('react-native').Text,
  View: jest.requireActual('react-native').View,
  useThemeColor: () => '#000',
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSync.mockResolvedValue(undefined);
});

test('Android never forwards iOS data detectors to the native WebView', async () => {
  const original = Platform.OS;
  try {
    Platform.OS = 'android';
    const host = await render(<ZhihuWebScreen />);
    const web = await host.findByTestId('zhihu-web');
    expect(web.props.dataDetectorTypes).toBeUndefined();
    expect(
      web.props.onShouldStartLoadWithRequest({ url: 'intent://example' }),
    ).toBe(false);
  } finally {
    Platform.OS = original;
  }
});

test('keeps web navigation in one view and intercepts external protocols before Linking', async () => {
  const host = await render(<ZhihuWebScreen />);
  const web = await host.findByTestId('zhihu-web');
  expect(web.props.source.uri).toBe('https://www.zhihu.com/');
  expect(web.props.originWhitelist).toEqual(['*']);
  expect(web.props.setSupportMultipleWindows).toBe(false);
  expect(web.props.allowsLinkPreview).toBe(false);
  expect(web.props.dataDetectorTypes).toEqual(['none']);
  const allow = web.props.onShouldStartLoadWithRequest;
  for (const url of [
    'https://zhuanlan.zhihu.com/p/1',
    'https://example.org/',
    'about:blank',
  ]) {
    expect(allow({ url })).toBe(true);
  }
  for (const url of [
    'zhihu://question/42',
    'intent://example',
    'tel:123',
    'mailto:a@example.org',
    'file:///test',
    'javascript:void(0)',
    'data:text/html,test',
    'invalid',
  ]) {
    expect(allow({ url })).toBe(false);
  }
  const popup = (targetUrl: string) =>
    web.props.onOpenWindow({ nativeEvent: { targetUrl } });
  popup('zhihu://question/42');
  expect(mockInject).not.toHaveBeenCalled();
  popup('https://example.org/');
  expect(mockInject).toHaveBeenCalledWith(
    expect.stringContaining('https://example.org/'),
  );
  const url = 'https://www.zhihu.com/question/42';
  expect(allow({ url, isTopFrame: true, navigationType: 'click' })).toBe(false);
  expect(mockInject).toHaveBeenCalledWith(expect.stringContaining(url));
  expect(allow({ url, isTopFrame: true, navigationType: 'formsubmit' })).toBe(
    true,
  );
  expect(host.queryByText('上一页')).toBeNull();
  await act(() =>
    web.props.onNavigationStateChange({
      url: 'https://example.org/',
      canGoBack: true,
    }),
  );
  await fireEvent.press(host.getByText('上一页'));
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('waits for the selected session, discards stale results and retries failures', async () => {
  let complete: (() => void) | undefined;
  mockSync
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    )
    .mockRejectedValueOnce(new Error());
  const host = await render(<ZhihuWebScreen />);
  expect(host.queryByTestId('zhihu-web')).toBeNull();
  mockVersion++;
  await host.rerender(<ZhihuWebScreen />);
  await act(() => complete?.());
  expect(host.queryByTestId('zhihu-web')).toBeNull();
  await fireEvent.press(await host.findByText('重新加载'));
  await host.findByTestId('zhihu-web');
  await host.unmount();
  expect(mockFinish).toHaveBeenCalledTimes(3);
});
