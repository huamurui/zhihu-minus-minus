import { useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';
import { useThemeColor } from '@/components/Themed';
import {
  isAllowedLoginNavigation,
  isQqLoginEntry,
  LOGIN_IN_APP_HINT,
} from '@/utils/loginWebView';
import { showToast } from '@/utils/toast';
import { ANDROID_DESKTOP_USER_AGENT } from '@/utils/webViewUserAgent';

export type LoginMode = 'mobile' | 'qr';

const ZHIHU_SIGNIN = { uri: 'https://www.zhihu.com/signin' };
// QQ's page retries the app handoff in an iframe; keep the hint readable.
const BLOCKED_HINT_COOLDOWN_MS = 3000;

// Fit the desktop sign-in page even if it declares a device-width viewport.
// Leave other pages (including third-party authorization) to their own layout.
const DESKTOP_VIEWPORT = `
  if (location.origin === 'https://www.zhihu.com' && location.pathname === '/signin') {
    let viewport = document.querySelector('meta[name="viewport"]');
    if (!viewport) {
      viewport = document.createElement('meta');
      viewport.name = 'viewport';
      document.head.appendChild(viewport);
    }
    let lastWidth = 0;
    const fitPage = () => {
      const visual = window.visualViewport;
      const width = Math.round(visual ? visual.width * visual.scale : window.innerWidth);
      if (width <= 0 || width === lastWidth) return;
      lastWidth = width;
      viewport.content = 'width=980,initial-scale=' + Math.min(1, width / 980) + ',user-scalable=yes';
    };
    fitPage();
    window.addEventListener('resize', fitPage);
  }
  true;
`;

function isZhihuHomepage(url: string): boolean {
  try {
    const page = new URL(url);
    return page.origin === 'https://www.zhihu.com' && page.pathname === '/';
  } catch {
    return false;
  }
}

export function OfficialLoginWebView({
  mode,
  onLoginRedirect,
}: {
  mode: LoginMode;
  onLoginRedirect: () => void;
}) {
  const primaryColor = useThemeColor({}, 'primary');
  const surfaceColor = useThemeColor({}, 'surface');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({}, 'border');
  const [loading, setLoading] = useState(true);
  const [blockedHandoff, setBlockedHandoff] = useState(false);
  const [qqDesktop, setQqDesktop] = useState(false);
  const [qqUrl, setQqUrl] = useState<string | null>(null);
  const mounted = useRef(false);
  const blockedHintAt = useRef(0);
  const webViewRef = useRef<WebView<WebViewProps>>(null);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const openQqDesktop = (url: string) => {
    setQqDesktop(true);
    setQqUrl(url);
    setLoading(true);
  };

  const shouldOpenQqDesktop = (url: string) =>
    mode === 'mobile' && !qqDesktop && isQqLoginEntry(url);

  const hintBlockedHandoff = () => {
    setBlockedHandoff(true);
    const now = Date.now();
    if (now - blockedHintAt.current < BLOCKED_HINT_COOLDOWN_MS) return;
    blockedHintAt.current = now;
    showToast(LOGIN_IN_APP_HINT);
  };

  const openInPlace = (url: string) => {
    if (!mounted.current) return;
    if (!isAllowedLoginNavigation(url)) {
      hintBlockedHandoff();
      return;
    }
    if (shouldOpenQqDesktop(url)) {
      openQqDesktop(url);
      return;
    }
    webViewRef.current?.injectJavaScript(
      `window.location.assign(${JSON.stringify(url)}); true;`,
    );
  };

  const desktop = mode === 'qr' || qqDesktop;
  return (
    <View style={{ flex: 1 }}>
      {blockedHandoff && (
        <View
          style={{
            paddingHorizontal: 16,
            paddingVertical: 8,
            backgroundColor: surfaceColor,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: borderColor,
          }}
        >
          <Text style={{ color: textColor, fontSize: 13, lineHeight: 18 }}>
            {LOGIN_IN_APP_HINT}
          </Text>
        </View>
      )}
      <WebView<WebViewProps>
        key={qqDesktop ? 'qq-desktop' : mode}
        ref={webViewRef}
        source={qqUrl ? { uri: qqUrl } : ZHIHU_SIGNIN}
        sharedCookiesEnabled
        incognito={false}
        contentMode={desktop ? 'desktop' : 'mobile'}
        userAgent={
          desktop && Platform.OS === 'android'
            ? ANDROID_DESKTOP_USER_AGENT
            : undefined
        }
        // A whitelist miss hands the URL to Linking before our callback. Decide every scheme here.
        originWhitelist={['*']}
        setSupportMultipleWindows={false}
        onOpenWindow={({ nativeEvent: { targetUrl } }) =>
          openInPlace(targetUrl)
        }
        onShouldStartLoadWithRequest={({ url }) => {
          if (isAllowedLoginNavigation(url)) {
            if (shouldOpenQqDesktop(url)) {
              openQqDesktop(url);
              return false;
            }
            return true;
          }
          hintBlockedHandoff();
          return false;
        }}
        onLoad={({ nativeEvent: { url } }) => {
          if (!mounted.current) return;
          if (isZhihuHomepage(url)) {
            // Android may deliver onPageFinished before it reports 100% progress.
            onLoginRedirect();
          } else if (desktop) {
            webViewRef.current?.injectJavaScript(DESKTOP_VIEWPORT);
          }
        }}
        onNavigationStateChange={({ url, loading: pageLoading }) => {
          if (
            mounted.current &&
            pageLoading &&
            isAllowedLoginNavigation(url) &&
            shouldOpenQqDesktop(url)
          ) {
            openQqDesktop(url);
            return;
          }
          // Android mobile sign-in may leave the homepage before it finishes.
          const checkOnStart = Platform.OS === 'android' && mode === 'mobile';
          if (
            mounted.current &&
            (!pageLoading || checkOnStart) &&
            isZhihuHomepage(url)
          ) {
            onLoginRedirect();
          }
        }}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
      />
      {loading && (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.loading]}
        >
          <ActivityIndicator size="large" color={primaryColor} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
});
