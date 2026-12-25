import { useQueryClient } from '@tanstack/react-query';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewProps } from 'react-native-webview';
import { QueryErrorView } from '@/components/QueryErrorView';
import { Text, useThemeColor } from '@/components/Themed';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { syncNativeSessionCookies } from '@/utils/authSession';
import { beginWebsiteVisit, finishWebsiteVisit } from '@/utils/websiteVisit';
import { ANDROID_DESKTOP_USER_AGENT } from '@/utils/webViewUserAgent';
import { getZhihuErrorCode, ZHIHU_RISK_CONTROL_CODE } from '@/utils/zhihuError';

const HOME = 'https://www.zhihu.com/';

/** The page to open first: a path on Zhihu's own site, or its home page. */
function startUrl(path: string | undefined) {
  if (!path?.startsWith('/')) return HOME;
  try {
    const url = new URL(path, HOME);
    return url.origin === new URL(HOME).origin ? url.href : HOME;
  } catch {
    return HOME;
  }
}

function webHost(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.host
      : '';
  } catch {
    return '';
  }
}

export default function ZhihuWebScreen() {
  const { path } = useLocalSearchParams<{ path?: string }>();
  const version = useAuthStore(() => getAuthSessionVersion());
  const [attempt, setAttempt] = useState(0);
  return (
    <Browser
      key={`${version}:${attempt}`}
      url={startUrl(path)}
      retry={() => setAttempt((value) => value + 1)}
    />
  );
}

function Browser({ url, retry }: { url: string; retry: () => void }) {
  const queryClient = useQueryClient();
  const ref = useRef<WebView<WebViewProps>>(null);
  const [status, setStatus] = useState<'preparing' | 'ready' | 'error'>(
    'preparing',
  );
  const [canGoBack, setCanGoBack] = useState(false);
  const [host, setHost] = useState(webHost(url));
  const link = useThemeColor({}, 'link');
  const background = useThemeColor({}, 'background');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      // Website account changes must never be imported into the selected app account.
      beginWebsiteVisit();
      syncNativeSessionCookies(useAuthStore.getState().cookies).then(
        () => {
          if (active) setStatus('ready');
        },
        () => {
          if (active) setStatus('error');
        },
      );
      return () => {
        active = false;
        setStatus('preparing');
        setCanGoBack(false);
        setHost(webHost(url));
        void finishWebsiteVisit().then((renewed) => {
          if (!renewed) return;
          // The list that sent the reader here can load now.
          void queryClient.refetchQueries({
            type: 'active',
            predicate: ({ state }) =>
              getZhihuErrorCode(state.error) === ZHIHU_RISK_CONTROL_CODE,
          });
        });
      };
    }, [queryClient, url]),
  );

  function openInPlace(url: string) {
    if (!webHost(url)) return;
    ref.current?.injectJavaScript(
      `window.location.assign(${JSON.stringify(url)}); true;`,
    );
  }

  const back = useCallback(() => {
    if (!canGoBack || !ref.current) return false;
    ref.current.goBack();
    return true;
  }, [canGoBack]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        back,
      );
      return () => subscription.remove();
    }, [back]),
  );

  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      style={{ flex: 1, backgroundColor: background }}
    >
      <Stack.Screen
        options={{
          title: host.endsWith('.zhihu.com') || !host ? '知乎网页版' : host,
          headerRight: () =>
            canGoBack && status === 'ready' ? (
              <Pressable accessibilityRole="button" hitSlop={10} onPress={back}>
                <Text style={{ color: link }}>上一页</Text>
              </Pressable>
            ) : null,
        }}
      />
      {status === 'error' ? (
        <QueryErrorView message="知乎网页版加载失败，请重试" onRetry={retry} />
      ) : status === 'preparing' ? (
        <ActivityIndicator style={{ flex: 1 }} color={link} />
      ) : (
        <WebView<WebViewProps>
          ref={ref}
          testID="zhihu-web"
          source={{ uri: url }}
          sharedCookiesEnabled
          contentMode="desktop"
          userAgent={
            Platform.OS === 'android' ? ANDROID_DESKTOP_USER_AGENT : undefined
          }
          startInLoadingState
          allowsBackForwardNavigationGestures
          allowsLinkPreview={false}
          // Android Fabric crashes parsing a scalar here. Only iOS uses detectors.
          dataDetectorTypes={Platform.OS === 'ios' ? ['none'] : undefined}
          javaScriptCanOpenWindowsAutomatically={false}
          setSupportMultipleWindows={false}
          // A whitelist miss invokes Linking before our callback. Decide every scheme here.
          originWhitelist={['*']}
          onOpenWindow={({ nativeEvent }) => openInPlace(nativeEvent.targetUrl)}
          onShouldStartLoadWithRequest={({
            url,
            navigationType,
            isTopFrame,
          }) => {
            if (url === 'about:blank') return true;
            if (!webHost(url)) return false;
            // Reissue tapped links as page navigation so iOS cannot hand a
            // Universal Link to an installed app. Preserve forms and history.
            if (
              Platform.OS === 'ios' &&
              isTopFrame &&
              navigationType === 'click'
            ) {
              openInPlace(url);
              return false;
            }
            return true;
          }}
          onNavigationStateChange={({ url, canGoBack }) => {
            setHost(webHost(url));
            setCanGoBack(canGoBack);
          }}
          onError={() => setStatus('error')}
        />
      )}
    </SafeAreaView>
  );
}
