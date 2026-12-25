import { act, fireEvent, render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import type { WebViewProps } from 'react-native-webview';
import ZhihuWebScreen from '../src/app/settings/zhihu-web';
import { QueryErrorView } from '../src/components/QueryErrorView';

let mockVersion = 1;
let mockPath: string | undefined;
let mockCookies: string | null;
const mockPush = jest.fn();
const mockRefetch = jest.fn();
const mockSync = jest.fn<Promise<void>, []>();
const mockFinish = jest.fn<Promise<boolean>, []>();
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
  useLocalSearchParams: () => ({ path: mockPath }),
  useRouter: () => ({ push: mockPush }),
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
  useAuthStore: Object.assign(
    (selector: (state: unknown) => unknown) =>
      selector({ cookies: mockCookies }),
    { getState: () => ({ cookies: null }) },
  ),
}));
jest.mock('../src/utils/authSession', () => ({
  syncNativeSessionCookies: () => mockSync(),
}));
jest.mock('../src/utils/websiteVisit', () => ({
  beginWebsiteVisit: jest.fn(),
  finishWebsiteVisit: () => mockFinish(),
}));
jest.mock('@tanstack/react-query', () => {
  const client = {
    refetchQueries: (filters: unknown) => mockRefetch(filters),
  };
  return { useQueryClient: () => client };
});
jest.mock('@/components/icons/Icon', () => ({ Icon: 'Icon' }));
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
  mockFinish.mockResolvedValue(false);
  mockPath = undefined;
  mockCookies = 'z_c0=synthetic';
});

const refused = {
  response: { status: 403, data: { error: { code: 40362 } } },
};

test.each([
  ['/people/demo/followers', 'https://www.zhihu.com/people/demo/followers'],
  ['//example.org/', 'https://www.zhihu.com/'],
  ['/\\example.org/', 'https://www.zhihu.com/'],
  ['https://example.org/', 'https://www.zhihu.com/'],
  [undefined, 'https://www.zhihu.com/'],
])('opens %s as %s', async (path, url) => {
  mockPath = path;
  const host = await render(<ZhihuWebScreen />);
  expect((await host.findByTestId('zhihu-web')).props.source.uri).toBe(url);
});

test('leaving loads what Zhihu had refused, if the visit helped', async () => {
  const host = await render(<ZhihuWebScreen />);
  await host.findByTestId('zhihu-web');
  mockFinish.mockResolvedValue(true);
  await host.unmount();
  expect(mockRefetch).toHaveBeenCalledTimes(1);
  const { type, predicate } = mockRefetch.mock.calls[0][0];
  expect(type).toBe('active');
  expect(predicate({ state: { error: refused } })).toBe(true);
  expect(predicate({ state: { error: new Error() } })).toBe(false);
  expect(predicate({ state: { error: null } })).toBe(false);
});

test('a list Zhihu refuses offers its page on the website', async () => {
  const props = { onRetry: jest.fn(), webPath: '/people/demo/followers' };
  const host = await render(<QueryErrorView {...props} error={new Error()} />);
  expect(host.queryByText('在网页中打开')).toBeNull();
  await host.rerender(<QueryErrorView {...props} error={refused} />);
  await fireEvent.press(host.getByText('在网页中打开'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/settings/zhihu-web',
    params: { path: '/people/demo/followers' },
  });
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

test('a guest is offered sign-in instead, only when Zhihu refused', async () => {
  mockCookies = null;
  const props = { onRetry: jest.fn(), webPath: '/people/demo/followers' };
  const host = await render(<QueryErrorView {...props} error={new Error()} />);
  expect(host.queryByText('去登录')).toBeNull();
  for (const status of [401, 403]) {
    await host.rerender(
      <QueryErrorView {...props} error={{ response: { status, data: {} } }} />,
    );
    await fireEvent.press(host.getByText('去登录'));
    expect(mockPush).toHaveBeenLastCalledWith('/login');
  }
  await host.rerender(<QueryErrorView {...props} error={refused} />);
  expect(host.queryByText('在网页中打开')).toBeNull();
  mockCookies = 'z_c0=synthetic';
  await host.rerender(
    <QueryErrorView
      {...props}
      error={{ response: { status: 403, data: {} } }}
    />,
  );
  expect(host.queryByText('去登录')).toBeNull();
});
