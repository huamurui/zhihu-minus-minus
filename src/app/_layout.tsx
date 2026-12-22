import * as Sentry from '@sentry/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  DarkTheme,
  DefaultTheme,
  type Href,
  ThemeProvider,
  usePathname,
  useRouter,
} from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { vars } from 'nativewind';
import { useEffect, useRef, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootSiblingParent } from 'react-native-root-siblings';
import { ClipboardLinkModal } from '@/components/ClipboardLinkModal';
import { CollectionSelectorModal } from '@/components/CollectionSelectorModal';
import { CollectionToastOverlay } from '@/components/CollectionToastOverlay';
import { DoubleTapActionSheet } from '@/components/DoubleTapActionSheet';
import { GradientMaskOverlay } from '@/components/GradientMaskOverlay';
import { useInitialStackHeaders } from '@/components/navigation/useInitialStackHeaders';
import { ScreenOverlayHost } from '@/components/overlays/ScreenOverlay';
import { ProfileAvatarBridgeOverlay } from '@/components/profile/ProfileAvatarBridge';
import { useRuntimeThemeColors } from '@/components/Themed';
import { UpdateChecker } from '@/components/UpdateChecker';
import { VerificationModal } from '@/components/VerificationModal';
import { AdaptiveStack as Stack } from '@/features/adaptive-layout/AdaptiveStack';
import { AndroidBackNavigation } from '@/features/adaptive-layout/AndroidBackNavigation';
import { NativeBackProvider } from '@/features/adaptive-layout/NativeBackProvider';
import { useQueryConnectivity } from '@/hooks/useQueryConnectivity';
import { useNavigationBarTheme } from '@/modules/navigation-bar';
import { useInitialSettingsReady } from '@/store/useSettingsStore';
import {
  useSyncThemeWithNativeWind,
  useThemeStore,
} from '@/store/useThemeStore';
import { themeVariables } from '@/utils/themeVariables';
import { isExpoInternalUrl, parseZhihuUrl } from '@/utils/url';
import '../global.css';
import * as Clipboard from 'expo-clipboard';
import { AppState, type AppStateStatus, Linking, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  startTraceMonitors,
  traceRoute,
} from '@/features/diagnostics/tapTrace';
import { consumeAppClipboardText } from '@/utils/clipboard';
import { createAppQueryClient } from '@/utils/queryClient';
import { initializeTelemetry } from '@/utils/telemetry';
import { initializeTelemetryPreferences } from '@/utils/telemetryPreferences';

export { AppErrorBoundary as ErrorBoundary } from '@/components/AppErrorBoundary';

initializeTelemetry();
initializeTelemetryPreferences();

// 保持启动页显示，直到资源加载完成
SplashScreen.preventAutoHideAsync();

const queryClient = createAppQueryClient();
// 临时诊断：底部栏点击无效。
startTraceMonitors(queryClient);

export const unstable_settings = {
  anchor: '(tabs)',
  initialRouteName: '(tabs)',
};

const screenLayout = ({
  children,
  route,
}: React.PropsWithChildren<{ route: { key: string } }>) => (
  <NativeBackProvider routeKey={route.key}>
    <ScreenOverlayHost>{children}</ScreenOverlayHost>
  </NativeBackProvider>
);

function RootLayout() {
  useQueryConnectivity(queryClient);
  const router = useRouter();
  const headers = useInitialStackHeaders();
  const isDark = useThemeStore((state) => state.isDark);
  useNavigationBarTheme(isDark);
  const hasThemeHydrated = useThemeStore((state) => state.hasHydrated);
  const settingsReady = useInitialSettingsReady();
  const appThemeColors = useRuntimeThemeColors();
  const currentTint = appThemeColors.primary;
  const baseNavigationTheme = isDark ? DarkTheme : DefaultTheme;
  const theme = {
    ...baseNavigationTheme,
    colors: {
      ...baseNavigationTheme.colors,
      primary: currentTint,
      background: appThemeColors.background,
      card: appThemeColors.backgroundSecondary,
      text: appThemeColors.text,
      border: appThemeColors.border,
      notification: appThemeColors.danger,
    },
  };

  // Sync NativeWind dark mode with zustand store
  useSyncThemeWithNativeWind();

  // 默认开启感应自动旋转
  useEffect(() => {
    async function enableAutoRotation() {
      try {
        await ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.DEFAULT,
        );
      } catch {
        console.warn('Failed to enable default screen auto-rotation');
      }
    }
    enableAutoRotation();
  }, []);

  const [clipboardModalVisible, setClipboardModalVisible] = useState(false);
  const [clipboardUrl, setClipboardUrl] = useState('');

  const lastCheckedUrlRef = useRef<string | null>(null);
  const pendingExternalPathRef = useRef<string | null>(null);

  // Observe hot-start links for clipboard de-duplication. Expo Router owns navigation.
  useEffect(() => {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (isExpoInternalUrl(url)) return;

      pendingExternalPathRef.current = parseZhihuUrl(url);
      setClipboardModalVisible(false);
    });

    return () => subscription.remove();
  }, []);

  // Check clipboard for Zhihu links when app becomes active
  useEffect(() => {
    const handleAppStateChange = async (nextAppState: AppStateStatus) => {
      if (nextAppState === 'background') {
        pendingExternalPathRef.current = null;
        return;
      }

      if (nextAppState === 'active') {
        try {
          const hasText = await Clipboard.hasStringAsync();
          if (hasText) {
            const text = await Clipboard.getStringAsync();
            if (text && consumeAppClipboardText(text)) {
              lastCheckedUrlRef.current = text;
              return;
            }

            if (
              text &&
              text !== lastCheckedUrlRef.current &&
              (text.includes('zhihu.com/') ||
                text.includes('zhuanlan.zhihu.com/'))
            ) {
              lastCheckedUrlRef.current = text;
              const urlMatch = text.match(
                /https?:\/\/(?:www\.|zhuanlan\.)?zhihu\.com\/[^\s]*/,
              );
              const url = urlMatch ? urlMatch[0] : null;
              if (url) {
                const pendingExternalPath = pendingExternalPathRef.current;
                pendingExternalPathRef.current = null;

                if (parseZhihuUrl(url) === pendingExternalPath) {
                  lastCheckedUrlRef.current = text;
                  return;
                }

                setClipboardUrl(url);
                setClipboardModalVisible(true);
              }
            }
          }
        } catch {
          console.warn('Failed to read clipboard on app active');
        }
      }
    };

    const subscription = AppState.addEventListener(
      'change',
      handleAppStateChange,
    );
    return () => {
      subscription.remove();
    };
  }, []);

  // 这里简单处理：如果以后需要加载字体，可以写在这里
  useEffect(() => {
    if (hasThemeHydrated && settingsReady) {
      void SplashScreen.hideAsync();
    }
  }, [hasThemeHydrated, settingsReady]);
  // The first screen must already know whether to request images and which
  // navigator to mount, including when a cached feed is immediately available.
  if (!settingsReady) return null;
  return (
    <GestureHandlerRootView
      // Native fade transitions make both screens translucent. Keep an opaque,
      // live-themed backdrop so they cannot reveal a stale native window color.
      style={[
        { flex: 1, backgroundColor: appThemeColors.background },
        vars(themeVariables(appThemeColors)),
      ]}
    >
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <RootSiblingParent>
            <ThemeProvider value={theme}>
              <ClipboardLinkModal
                visible={clipboardModalVisible}
                url={clipboardUrl}
                onClose={() => setClipboardModalVisible(false)}
                onOpen={() => {
                  setClipboardModalVisible(false);
                  const path = parseZhihuUrl(clipboardUrl);
                  if (path) {
                    router.push(path as Href);
                  }
                }}
              />
              <Stack
                screenLayout={screenLayout}
                screenOptions={{
                  headerStyle: {
                    backgroundColor: appThemeColors.backgroundSecondary,
                  },
                  headerTitleStyle: {
                    color: appThemeColors.text,
                    fontSize: 18,
                    fontWeight: '600',
                  },
                  // Back arrows match the text, as on the custom detail headers.
                  headerTintColor: appThemeColors.text,
                  headerShadowVisible: false,
                  headerBackButtonDisplayMode: 'minimal',
                }}
              >
                {/* 开发工具自带嵌套导航；生产环境会由 dev layout 重定向 */}
                <Stack.Screen name="dev" options={{ headerShown: false }} />

                {/* 底部 Tab 主框架 */}
                <Stack.Screen
                  name="(tabs)"
                  options={{
                    headerShown: false,
                    title: '知乎',
                    gestureEnabled: false,
                  }}
                />

                {/* 登录页：建议做成从底部弹出的 Modal */}
                <Stack.Screen
                  name="login/index"
                  options={{
                    presentation: 'modal',
                    headerLeft: () => null,
                  }}
                />

                <Stack.Screen
                  name="feedback/index"
                  options={{
                    headerShown: false,
                    presentation: 'card',
                  }}
                />

                {/* 发布相关页面：使用全屏 Modal */}
                <Stack.Screen
                  name="publish/answer"
                  options={{
                    presentation: 'fullScreenModal',
                    headerShown: false,
                  }}
                />
                <Stack.Screen
                  name="publish/article"
                  options={{
                    presentation: 'fullScreenModal',
                    headerShown: false,
                  }}
                />
                <Stack.Screen
                  name="publish/pin"
                  options={{
                    presentation: 'fullScreenModal',
                    headerShown: false,
                  }}
                />
                <Stack.Screen
                  name="publish/question"
                  options={{
                    presentation: 'fullScreenModal',
                    headerShown: false,
                  }}
                />

                {/* 问题详情页 */}
                <Stack.Screen
                  name="question/[id]/index"
                  options={{
                    ...headers.question,
                    animation: Platform.OS === 'android' ? 'fade' : 'default',
                  }}
                />

                <Stack.Screen name="article/[id]" options={headers.article} />
                <Stack.Screen name="question/[id]/log" options={headers.log} />
                <Stack.Screen
                  name="collections/index"
                  options={headers.collections}
                />
                <Stack.Screen name="search" options={headers.search} />
                <Stack.Screen
                  name="user/[id]/search"
                  options={headers.userSearch}
                />
                <Stack.Screen
                  name="user/[id]/index"
                  options={headers.profile}
                />
                <Stack.Screen
                  name="user/[id]/stream"
                  options={headers.stream}
                />

                {/* 回答详情页 */}
                <Stack.Screen
                  name="answer/[id]"
                  options={{
                    ...headers.answer,
                    animation: Platform.OS === 'android' ? 'fade' : 'default',
                  }}
                />

                {/* 游客预览页 */}
                <Stack.Screen
                  name="guest/detail"
                  options={{
                    ...headers.guest,
                    animation:
                      Platform.OS === 'android'
                        ? 'slide_from_right'
                        : 'default',
                  }}
                />
              </Stack>
              <RouteTracer />
              {Platform.OS === 'android' && <AndroidBackNavigation />}

              {Platform.OS !== 'ios' && <GradientMaskOverlay isDark={isDark} />}
              <ProfileAvatarBridgeOverlay />

              {/* 全局状态栏控制 */}
              <StatusBar style={isDark ? 'light' : 'dark'} />

              {/* 人机验证弹窗 */}
              <VerificationModal />

              {/* 首次双击正文的快捷动作引导 */}
              <DoubleTapActionSheet />

              {/* 全局收藏提醒和弹窗 */}
              <CollectionToastOverlay />
              <CollectionSelectorModal />
              <UpdateChecker />
            </ThemeProvider>
          </RootSiblingParent>
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
export default Sentry.wrap(RootLayout);

/** 诊断：记录路由变化。单独成组件，避免路由变化时重渲染整个根布局。 */
function RouteTracer() {
  const pathname = usePathname();
  useEffect(() => traceRoute(pathname), [pathname]);
  return null;
}
