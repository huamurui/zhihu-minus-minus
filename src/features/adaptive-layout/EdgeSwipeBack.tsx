import {
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { trace } from '@/features/diagnostics/tapTrace';
import {
  classifySwipeMove,
  MOVE_START_DISTANCE,
  PARALLAX,
  type SwipeBackMode,
  shouldCommitSwipe,
} from './edgeSwipe';
import {
  SwipeContext,
  SwipeModeContext,
  type SwipeState,
} from './swipeBackMode';

type TouchStart = {
  x: number;
  y: number;
  downAt: number;
  movedAt: number | null;
  /** 已经认领后不再重新判定，来回拖动都跟手。 */
  claimed: boolean;
};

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
 * 跟手的滑动返回：任意位置向右（或向左）拖，当前页随手指移动，上一页从另一侧错开处滑回原位。
 * 优先级最低：横向滚动、竖向列表、翻页、长按选字先拿到触摸时，返回手势直接放弃。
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
  const touch = useSharedValue<TouchStart>({
    x: 0,
    y: 0,
    downAt: 0,
    movedAt: null,
    claimed: false,
  });
  /** 本次手势的方向：1 向右，-1 向左。 */
  const direction = useSharedValue(1);
  const active = enabled && mode !== 'off' && !!sourceKey && !!destinationKey;
  const allowLeft = mode === 'both';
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
    return Gesture.Pan()
      .withTestId('edge-swipe-back')
      .enabled(active)
      .manualActivation(true)
      .maxPointers(1)
      .onTouchesDown((event, manager) => {
        runOnJS(trace)(`手势 按下 allowLeft=${allowLeft}`);
        const point = event.allTouches[0];
        if (!point || event.numberOfTouches > 1 || width.value <= 0) {
          manager.fail();
          return;
        }
        touch.value = {
          x: point.absoluteX,
          y: point.absoluteY,
          downAt: Date.now(),
          movedAt: null,
          claimed: false,
        };
      })
      .onTouchesMove((event, manager) => {
        const point = event.allTouches[0];
        if (!point || event.numberOfTouches > 1) {
          manager.fail();
          return;
        }
        const start = touch.value;
        // 触摸事件在手势激活后仍会继续送来，这里只负责激活前的判定。
        if (start.claimed) return;
        const dx = point.absoluteX - start.x;
        const dy = point.absoluteY - start.y;
        let movedAt = start.movedAt;
        if (movedAt === null && Math.hypot(dx, dy) > MOVE_START_DISTANCE) {
          movedAt = Date.now();
          touch.value = { ...start, movedAt };
        }
        const decision = classifySwipeMove(
          dx,
          dy,
          movedAt === null ? null : movedAt - start.downAt,
          allowLeft,
        );
        if (decision !== 'wait') {
          runOnJS(trace)(
            `手势 判定 ${decision} dx=${dx.toFixed(1)} dy=${dy.toFixed(1)}`,
          );
        }
        if (decision === 'right' || decision === 'left') {
          direction.value = decision === 'right' ? 1 : -1;
          touch.value = { ...touch.value, claimed: true };
          manager.activate();
        } else if (decision === 'fail') manager.fail();
      })
      .onTouchesUp((_event, manager) => {
        // 没有激活就松手：结束识别，不影响点击。
        manager.end();
      })
      .onStart(() => {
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
      .onFinalize((event, success) => {
        runOnJS(trace)(
          `手势 结束 success=${success} state=${event.state} tx=${event.translationX.toFixed(0)}`,
        );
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
    sourceKey,
    destinationKey,
    onCommit,
    translateX,
    width,
    source,
    destination,
    touch,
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
        0.12 * (1 - Math.abs(swipe.translateX.value) / swipe.width.value),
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
