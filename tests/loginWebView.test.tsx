import { act, render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { OfficialLoginWebView } from '../src/components/OfficialLoginWebView';
import {
  isAllowedLoginNavigation,
  isQqLoginEntry,
  LOGIN_IN_APP_HINT,
} from '../src/utils/loginWebView';

const mockInject = jest.fn();
const mockShowToast = jest.fn();

jest.mock('react-native-webview', () => {
  const React: typeof import('react') = jest.requireActual('react');
  return {
    WebView: React.forwardRef((props: Record<string, unknown>, ref) => {
      React.useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
      return React.createElement(jest.requireActual('react-native').View, {
        ...props,
        testID: 'official-login-webview',
      });
    }),
  };
});
jest.mock('../src/utils/toast', () => ({
  showToast: (...args: unknown[]) => mockShowToast(...args),
}));
jest.mock('../src/components/Themed', () => ({
  useThemeColor: () => '#00f',
}));

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function renderLogin(mode: 'mobile' | 'qr' = 'mobile') {
  const onLoginRedirect = jest.fn();
  const host = await render(
    <OfficialLoginWebView mode={mode} onLoginRedirect={onLoginRedirect} />,
  );
  return {
    host,
    web: host.getByTestId('official-login-webview'),
    onLoginRedirect,
  };
}

async function navigate(
  host: Awaited<ReturnType<typeof render>>,
  url: string,
): Promise<boolean> {
  const web = host.getByTestId('official-login-webview');
  let allowed = false;
  await act(() => {
    allowed = web.props.onShouldStartLoadWithRequest({ url });
  });
  return allowed;
}

describe('isAllowedLoginNavigation', () => {
  test.each([
    'https://www.zhihu.com/signin',
    'http://www.zhihu.com/',
    'https://graph.qq.com/oauth2.0/authorize?client_id=100490701',
    'https://xui.ptlogin2.qq.com/cgi-bin/xlogin?appid=716027609',
    'https://www.zhihu.com/oauth/callback/qqconn?code=synthetic',
    'about:blank',
  ])('allows %s', (url) => {
    expect(isAllowedLoginNavigation(url)).toBe(true);
  });

  test.each([
    'mqqapi://card/show_pslcard?src_type=internal&version=1',
    'mqqopensdkapi://bizAgent/qqconnect',
    'wtloginmqq://ptlogin/do_login?appid=100490701',
    'wtloginmqq2://ptlogin/do_login',
    'tencent://message/?uin=10000',
    'intent://www.zhihu.com/#Intent;scheme=https;end',
    'weixin://dl/business',
    'javascript:alert(1)',
    'file:///etc/hosts',
    '',
    'not a url',
  ])('blocks %s', (url) => {
    expect(isAllowedLoginNavigation(url)).toBe(false);
  });
});

describe('isQqLoginEntry', () => {
  test.each([
    'https://www.zhihu.com/oauth/redirect/login/qqconn?next=%2Foauth%2Faccount_callback&from=%2F',
    'https://graph.qq.com/oauth2.0/authorize?client_id=100490701',
    'https://graph.qq.com/oauth2.0/show?which=Login&display=pc',
    'https://xui.ptlogin2.qq.com/cgi-bin/xlogin?appid=716027609',
    'https://openmobile.qq.com/oauth2.0/m_authlist',
  ])('recognizes %s', (url) => {
    expect(isQqLoginEntry(url)).toBe(true);
  });

  test.each([
    'https://www.zhihu.com/signin',
    'https://www.zhihu.com/oauth/callback/qqconn?code=synthetic',
    'https://open.weixin.qq.com/connect/qrconnect?appid=wx268fcfe924dcb171',
    'mqqapi://card/show_pslcard',
    '',
    'not a url',
  ])('ignores %s', (url) => {
    expect(isQqLoginEntry(url)).toBe(false);
  });
});

test('decides every scheme in JS so the WebView never hands a URL to Linking', async () => {
  const { web } = await renderLogin();
  expect(web.props.originWhitelist).toEqual(['*']);
  expect(web.props.setSupportMultipleWindows).toBe(false);
});

test('keeps web pages inside the login WebView without showing the handoff hint', async () => {
  const { host } = await renderLogin();
  for (const url of [
    'https://www.zhihu.com/signin',
    'http://www.zhihu.com/',
    'https://www.zhihu.com/oauth/callback/qqconn?code=synthetic',
    'about:blank',
  ]) {
    expect(await navigate(host, url)).toBe(true);
  }
  expect(mockShowToast).not.toHaveBeenCalled();
  expect(host.queryByText(LOGIN_IN_APP_HINT)).toBeNull();
});

test.each([
  'mqqapi://card/show_pslcard?src_type=internal&version=1',
  'mqqopensdkapi://bizAgent/qqconnect',
  'wtloginmqq://ptlogin/do_login?appid=100490701',
  'tencent://message/?uin=10000',
  'intent://www.zhihu.com/#Intent;scheme=https;end',
])(
  'blocks the QQ app handoff %s and keeps the in-app scan hint',
  async (url) => {
    const { host } = await renderLogin();
    expect(await navigate(host, url)).toBe(false);
    expect(mockShowToast).toHaveBeenCalledWith(LOGIN_IN_APP_HINT);
    expect(host.getByText(LOGIN_IN_APP_HINT)).toBeTruthy();
  },
);

test('rate limits the hint while QQ keeps retrying the app handoff', async () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(10_000);
  const { host } = await renderLogin();
  expect(await navigate(host, 'mqqapi://card/show_pslcard')).toBe(false);
  expect(mockShowToast).toHaveBeenCalledTimes(1);

  now.mockReturnValue(10_500);
  expect(await navigate(host, 'mqqapi://card/show_pslcard')).toBe(false);
  expect(mockShowToast).toHaveBeenCalledTimes(1);

  now.mockReturnValue(13_000);
  expect(await navigate(host, 'mqqapi://card/show_pslcard')).toBe(false);
  expect(mockShowToast).toHaveBeenCalledTimes(2);
});

test('routes popup targets through the same scheme guard', async () => {
  const { host, web } = await renderLogin();
  const target =
    'https://www.zhihu.com/oauth/callback/qqconn?code=synthetic&state=synthetic';
  await act(() => {
    web.props.onOpenWindow({ nativeEvent: { targetUrl: target } });
  });
  expect(mockInject).toHaveBeenCalledWith(
    `window.location.assign(${JSON.stringify(target)}); true;`,
  );
  expect(mockShowToast).not.toHaveBeenCalled();

  mockInject.mockClear();
  await act(() => {
    web.props.onOpenWindow({
      nativeEvent: { targetUrl: 'mqqapi://card/show_pslcard' },
    });
  });
  expect(mockInject).not.toHaveBeenCalled();
  expect(mockShowToast).toHaveBeenCalledWith(LOGIN_IN_APP_HINT);
  expect(host.getByText(LOGIN_IN_APP_HINT)).toBeTruthy();
});

test('reloads the QQ login entry with a desktop UA so QQ shows its scan page', async () => {
  const original = Platform.OS;
  Platform.OS = 'android';
  try {
    const { host } = await renderLogin();
    const entry =
      'https://www.zhihu.com/oauth/redirect/login/qqconn?next=%2Foauth%2Faccount_callback&from=%2F';
    expect(await navigate(host, entry)).toBe(false);

    const desktopWeb = host.getByTestId('official-login-webview');
    expect(desktopWeb.props.source).toEqual({ uri: entry });
    expect(desktopWeb.props.contentMode).toBe('desktop');
    expect(desktopWeb.props.userAgent).toContain('X11');
    expect(mockShowToast).not.toHaveBeenCalled();
    expect(host.queryByText(LOGIN_IN_APP_HINT)).toBeNull();
  } finally {
    Platform.OS = original;
  }
});

test('switches to desktop when a QQ page starts loading from a redirect', async () => {
  const { host, web } = await renderLogin();
  const qqUrl = 'https://xui.ptlogin2.qq.com/cgi-bin/xlogin?appid=716027609';
  await act(() => {
    web.props.onNavigationStateChange({ url: qqUrl, loading: true });
  });
  const desktopWeb = host.getByTestId('official-login-webview');
  expect(desktopWeb.props.source).toEqual({ uri: qqUrl });
  expect(desktopWeb.props.contentMode).toBe('desktop');
});

test('switches a QQ popup to desktop instead of opening it through the page', async () => {
  const { host, web } = await renderLogin();
  const qqUrl = 'https://graph.qq.com/oauth2.0/authorize?client_id=100490701';
  await act(() => {
    web.props.onOpenWindow({ nativeEvent: { targetUrl: qqUrl } });
  });
  expect(mockInject).not.toHaveBeenCalled();
  const desktopWeb = host.getByTestId('official-login-webview');
  expect(desktopWeb.props.source).toEqual({ uri: qqUrl });
  expect(desktopWeb.props.contentMode).toBe('desktop');
});

test('keeps QQ pages in place when the sign-in page is already desktop', async () => {
  const { host } = await renderLogin('qr');
  const qqUrl = 'https://graph.qq.com/oauth2.0/authorize?client_id=100490701';
  expect(await navigate(host, qqUrl)).toBe(true);
  expect(host.getByTestId('official-login-webview').props.source).toEqual({
    uri: 'https://www.zhihu.com/signin',
  });
});

test('keeps the QQ callback inside the WebView and finishes login on the homepage', async () => {
  const { host, web, onLoginRedirect } = await renderLogin();
  const callback =
    'https://www.zhihu.com/oauth/callback/qqconn?code=synthetic&state=synthetic';
  expect(await navigate(host, callback)).toBe(true);
  await act(() => {
    web.props.onNavigationStateChange({ url: callback, loading: false });
  });
  expect(onLoginRedirect).not.toHaveBeenCalled();

  await act(() => {
    web.props.onNavigationStateChange({
      url: 'https://www.zhihu.com/',
      loading: false,
    });
  });
  expect(onLoginRedirect).toHaveBeenCalledTimes(1);
});
