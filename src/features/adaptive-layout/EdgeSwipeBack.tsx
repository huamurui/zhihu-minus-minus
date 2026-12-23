import {
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { AppState, StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { trace } from '@/features/diagnostics/tapTrace';
import { getBackGestureInsets } from '@/modules/predictive-back';
import {
  getSwipeActivation,
  PARALLAX,
  type SwipeBackMode,
  shouldCommitSwipe,
  UNDERLAY_DIM,
} from './edgeSwipe';
import {
  SwipeContext,
  SwipeModeContext,
  type SwipeState,
} from './swipeBackMode';

/** 滑动返回的动画状态，页面栈和各页面的包裹层共用。 */
export function useEdgeSwipeState(width: number) {
  const translateX = useSharedValue(0);
  const widthValue = useSharedValue(width);
  const source = useSharedValue<string | null>(null);
  const destination = useSharedValue<string | null>(null);
  useLayoutEffect(() => {
    widthValue.value = width;
  }, [width, widthValue]);
  const state: SwipeState = useMemo(
    () => ({ translateX, width: widthValue, source, destination }),
    [translateX, widthValue, source, destination],
  );
  /**
   * 出栈完成后清理。三个值在 UI 线程同一帧内改，避免上一页先归位、
   * 当前页还没卸载时闪一帧。
   */
  const reset = useCallback(() => {
    runOnUI(() => {
      'worklet';
      source.value = null;
      destination.value = null;
      translateX.value = 0;
    })();
  }, [source, destination, translateX]);
  return { state, reset };
}

/**
 * 屏幕两边留给系统返回手势的宽度。系统要滑出一小段才接管触摸，快滑时我们的手势
 * 会先认领，两套返回动画叠在一起，所以从这里开始的滑动都让给系统。
 * 用户可能在系统设置里切换导航方式，回到应用时重新读取。
 */
function useBackGestureInsets(enabled: boolean) {
  const { width, height } = useWindowDimensions();
  const [insets, setInsets] = useState({ left: 0, right: 0 });
  // biome-ignore lint/correctness/useExhaustiveDependencies: 窗口尺寸变化（旋转、分屏）后要重新读取。
  useEffect(() => {
    if (!enabled) return;
    let mounted = true;
    const read = () => {
      getBackGestureInsets().then(
        (next) => {
          if (!mounted) return;
          setInsets((current) =>
            current.left === next.left && current.right === next.right
              ? current
              : next,
          );
        },
        () => undefined,
      );
    };
    read();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [enabled, width, height]);
  return insets;
}

/**
 * 跟手的滑动返回：任意位置向右（或向左）拖，当前页随手指移动，上一页从另一侧错开处滑回原位。
 * 从系统返回手势的区域开始的滑动不响应。优先级最低：横向滚动、竖向列表、长按选字先拿到触摸时，返回手势直接放弃；
 * 带翻页的页面只认向右拖，并抢在翻页前认领。
 * 全部动画在 UI 线程执行；确认返回后当前页已移出屏幕，再通知导航出栈。
 *
 * 页面通过 useSwipeBackMode 上报自己的模式。模式存在这个组件里，
 * 变化时只重新渲染手势本身，不会带着整个页面栈重渲染。
 */
export function EdgeSwipeGesture({
  state,
  enabled,
  defaultMode,
  sourceKey,
  destinationKey,
  onCommit,
  children,
}: {
  state: SwipeState;
  enabled: boolean;
  defaultMode: SwipeBackMode;
  sourceKey: string | undefined;
  destinationKey: string | undefined;
  onCommit: (sourceKey: string) => void;
  children: ReactNode;
}) {
  const [overrides, setOverrides] = useState<Record<string, SwipeBackMode>>({});
  const reportMode = useCallback(
    (routeKey: string, mode: SwipeBackMode | undefined) => {
      trace(`手势 上报 ${routeKey.slice(-6)} mode=${mode ?? '清除'}`);
      setOverrides((current) => {
        if (current[routeKey] === mode) return current;
        const next = { ...current };
        if (mode) next[routeKey] = mode;
        else delete next[routeKey];
        return next;
      });
    },
    [],
  );
  const mode = (sourceKey ? overrides[sourceKey] : undefined) ?? defaultMode;
  useLayoutEffect(() => {
    trace(`手势 当前模式 ${mode} 页面=${sourceKey?.slice(-6)} 启用=${enabled}`);
  }, [mode, sourceKey, enabled]);
  const { translateX, width, source, destination } = state;
  /** 本次手势的方向：1 向右，-1 向左。 */
  const direction = useSharedValue(1);
  const active = enabled && mode !== 'off' && !!sourceKey && !!destinationKey;
  const allowLeft = mode === 'both';
  const systemEdge = useBackGestureInsets(active);
  const gesture = useMemo(() => {
    const settleBack = () => {
      'worklet';
      translateX.value = withTiming(0, { duration: 180 }, (finished) => {
        if (finished) {
          source.value = null;
          destination.value = null;
        }
      });
    };
    const activation = getSwipeActivation(allowLeft);
    const pan = Gesture.Pan()
      .withTestId('edge-swipe-back')
      .enabled(active)
      .maxPointers(1)
      .hitSlop({ left: -systemEdge.left, right: -systemEdge.right })
      .activeOffsetX(activation.activeOffsetX)
      .failOffsetY(activation.failOffsetY);
    if (activation.failOffsetX !== undefined) {
      pan.failOffsetX(activation.failOffsetX);
    }
    return pan
      .onBegin(() => {
        runOnJS(trace)(`手势 按下 allowLeft=${allowLeft}`);
      })
      .onFinalize((event, success) => {
        runOnJS(trace)(
          `手势 结束 success=${success} state=${event.state} tx=${event.translationX.toFixed(0)}`,
        );
      })
      .onStart((event) => {
        runOnJS(trace)(`手势 激活 tx=${event.translationX.toFixed(1)}`);
        direction.value = event.translationX < 0 ? -1 : 1;
        translateX.value = 0;
        source.value = sourceKey ?? null;
        destination.value = destinationKey ?? null;
      })
      .onUpdate((event) => {
        const sign = direction.value;
        // 只沿手势方向移动，拖回起点后停在原位，不会反向露出另一侧。
        translateX.value =
          sign * Math.min(Math.max(event.translationX * sign, 0), width.value);
      })
      .onEnd((event, success) => {
        const total = width.value;
        const sign = direction.value;
        if (
          !success ||
          !shouldCommitSwipe(
            event.translationX * sign,
            event.velocityX * sign,
            total,
          )
        ) {
          settleBack();
          return;
        }
        const remaining = 1 - Math.abs(translateX.value) / total;
        translateX.value = withTiming(
          sign * total,
          { duration: Math.max(80, 220 * remaining) },
          (finished) => {
            if (finished && sourceKey) runOnJS(onCommit)(sourceKey);
            else settleBack();
          },
        );
      });
  }, [
    active,
    allowLeft,
    systemEdge,
    sourceKey,
    destinationKey,
    onCommit,
    translateX,
    width,
    source,
    destination,
    direction,
  ]);
  return (
    <SwipeModeContext.Provider value={reportMode}>
      <GestureDetector gesture={gesture}>{children}</GestureDetector>
    </SwipeModeContext.Provider>
  );
}

export const EdgeSwipeProvider = SwipeContext.Provider;

/**
 * 包住每个页面。拖动中的当前页跟手移动；上一页在手势期间显示并做错开动画，
 * 空闲时由 hiddenWhenIdle 决定是否隐藏（它平时被当前页完全盖住）。
 */
export function EdgeSwipeLayer({
  routeKey,
  hiddenWhenIdle,
  children,
}: {
  routeKey: string;
  hiddenWhenIdle: boolean;
  children: ReactNode;
}) {
  const swipe = useContext(SwipeContext);
  const dimStyle = useAnimatedStyle(() => {
    if (!swipe || swipe.destination.value !== routeKey) return { opacity: 0 };
    return {
      opacity:
        UNDERLAY_DIM *
        (1 - Math.abs(swipe.translateX.value) / swipe.width.value),
    };
  }, [routeKey]);
  const style = useAnimatedStyle(() => {
    if (!swipe) return {};
    const x = swipe.translateX.value;
    if (swipe.source.value === routeKey) {
      return { opacity: 1, transform: [{ translateX: x }] };
    }
    if (swipe.destination.value === routeKey) {
      // 向右拖时上一页从左侧滑入，向左拖时从右侧滑入。
      const offset = x >= 0 ? x - swipe.width.value : x + swipe.width.value;
      return { opacity: 1, transform: [{ translateX: offset * PARALLAX }] };
    }
    return { opacity: hiddenWhenIdle ? 0 : 1, transform: [{ translateX: 0 }] };
  }, [routeKey, hiddenWhenIdle]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {children}
      {/* 上一页在手势开始时略暗，随当前页移开逐渐变亮。 */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.dim, dimStyle]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ dim: { backgroundColor: '#000' } });
