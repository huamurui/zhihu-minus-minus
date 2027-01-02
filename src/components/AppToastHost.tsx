import { GlassView } from 'expo-glass-effect';
import { useEffect, useLayoutEffect, useState } from 'react';
import {
  Animated,
  Keyboard,
  type KeyboardEvent,
  Platform,
  Pressable,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type AppToast, useToastStore } from '@/store/useToastStore';
import {
  CONTENT_ACTION_BAR_HEIGHT,
  getContentActionBarBottom,
} from './contentActionBarLayout';
import { useIsLiquidGlassActive } from './surfaces/FloatingSurface';
import { Text, View } from './Themed';
import { useColorScheme } from './useColorScheme';
import { useNoticeSurface } from './useNoticeSurface';

const GAP = 12;

/**
 * 画出当前的提示。页面最外层放一个；弹窗是单独一层窗口，会盖住页面，所以每个弹窗
 * 里也放一个，由最上面的来画。
 */
export function AppToastHost() {
  const [host] = useState(() => ({}));
  const addHost = useToastStore((state) => state.addHost);
  const isTop = useToastStore((state) => state.hosts.at(-1) === host);
  useLayoutEffect(() => addHost(host), [addHost, host]);
  const toast = useToastStore((state) => (isTop ? state.toast : null));
  // 收起的动画里还要看得见原来的文字，动画完了才拿掉；平时什么都不挂。
  const [shown, setShown] = useState<AppToast | null>(null);
  const [clear] = useState(() => () => setShown(null));
  if (toast && toast !== shown) setShown(toast);
  if (!isTop || !shown) return null;
  return <ToastCard toast={shown} visible={toast !== null} onHidden={clear} />;
}

function ToastCard({
  toast,
  visible,
  onHidden,
}: {
  toast: AppToast;
  visible: boolean;
  onHidden: () => void;
}) {
  const dismiss = useToastStore((state) => state.dismiss);
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const glass = useIsLiquidGlassActive();
  const colorScheme = useColorScheme();
  const { surface, textColor, actionColor } = useNoticeSurface();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? 180 : 150,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) onHidden();
    });
    return () => animation.stop();
  }, [onHidden, progress, visible]);

  const { action } = toast;
  const resting =
    getContentActionBarBottom(insets.bottom) + CONTENT_ACTION_BAR_HEIGHT + GAP;
  return (
    <Animated.View
      testID="app-toast"
      pointerEvents={visible && action ? 'box-none' : 'none'}
      style={[
        styles.container,
        {
          bottom: keyboardHeight
            ? Math.max(resting, keyboardHeight + insets.bottom + GAP)
            : resting,
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [12, 0],
              }),
            },
          ],
        },
      ]}
    >
      <View
        accessibilityLiveRegion="polite"
        className={glass ? undefined : 'shadow-xl'}
        style={[
          styles.card,
          glass ? styles.clear : surface,
          action ? styles.withAction : null,
        ]}
      >
        {glass ? (
          <GlassView
            testID="toast-glass"
            pointerEvents="none"
            glassEffectStyle="regular"
            colorScheme={colorScheme}
            style={styles.glass}
          />
        ) : null}
        <Text style={[styles.message, { color: textColor }]} numberOfLines={3}>
          {toast.message}
        </Text>
        {action ? (
          <Pressable
            // NativeWind 会丢掉函数写法的样式，按钮的边距和点击高度就没了。
            cssInterop={false}
            accessibilityRole="button"
            onPress={() => {
              dismiss();
              action.onPress();
            }}
            style={({ pressed }) => [
              styles.action,
              { opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Text style={[styles.actionText, { color: actionColor }]}>
              {action.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

function useKeyboardHeight(): number {
  const [height, setHeight] = useState(() => Keyboard.metrics()?.height ?? 0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(
      ios ? 'keyboardWillShow' : 'keyboardDidShow',
      (event: KeyboardEvent) => setHeight(event.endCoordinates.height),
    );
    const hidden = Keyboard.addListener(
      ios ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setHeight(0),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return height;
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 99999,
  },
  clear: { backgroundColor: 'transparent' },
  glass: { ...StyleSheet.absoluteFill, borderRadius: 22 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 450,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  // 有按钮时铺开，按钮固定在右边，不随文字长短移动。
  withAction: { width: '100%', paddingRight: 8, paddingVertical: 2 },
  message: { flexShrink: 1, fontSize: 14, fontWeight: '600' },
  action: {
    marginLeft: 'auto',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  actionText: { fontSize: 14, fontWeight: '700' },
});
