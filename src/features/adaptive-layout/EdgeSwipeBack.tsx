import { type ReactNode, useContext, useLayoutEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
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
import { SwipeContext } from './swipeBackMode';

type TouchStart = {
  x: number;
  y: number;
  downAt: number;
  movedAt: number | null;
  allowLeft: boolean;
};

/**
 * 跟手的滑动返回：任意位置向右（或向左）拖，当前页随手指移动，上一页从另一侧错开处滑回原位。
 * 优先级最低：横向滚动、竖向列表、翻页、长按选字先拿到触摸时，返回手势直接放弃。
 * 全部动画在 UI 线程执行；确认返回后当前页已移出屏幕，再通知导航出栈。
 */
export function useEdgeSwipeBack({
  enabled,
  defaultMode,
  width,
  sourceKey,
  destinationKey,
  onCommit,
}: {
  enabled: boolean;
  defaultMode: SwipeBackMode;
  width: number;
  sourceKey: string | undefined;
  destinationKey: string | undefined;
  onCommit: (sourceKey: string) => void;
}) {
  const translateX = useSharedValue(0);
  const widthValue = useSharedValue(width);
  const source = useSharedValue<string | null>(null);
  const destination = useSharedValue<string | null>(null);
  const overrides = useSharedValue<Record<string, SwipeBackMode>>({});
  const touch = useSharedValue<TouchStart>({
    x: 0,
    y: 0,
    downAt: 0,
    movedAt: null,
    allowLeft: false,
  });
  /** 本次手势的方向：1 向右，-1 向左。 */
  const direction = useSharedValue(1);
  useLayoutEffect(() => {
    widthValue.value = width;
  }, [width, widthValue]);
  const state = useMemo(
    () => ({ translateX, width: widthValue, source, destination, overrides }),
    [translateX, widthValue, source, destination, overrides],
  );
  const active = enabled && !!sourceKey && !!destinationKey && width > 0;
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
        const point = event.allTouches[0];
        const mode =
          (sourceKey ? overrides.value[sourceKey] : undefined) ?? defaultMode;
        runOnJS(trace)(
          `手势 按下 mode=${mode} 覆盖=${sourceKey ? (overrides.value[sourceKey] ?? '无') : '无'} 默认=${defaultMode}`,
        );
        if (!point || mode === 'off' || event.numberOfTouches > 1) {
          manager.fail();
          return;
        }
        touch.value = {
          x: point.absoluteX,
          y: point.absoluteY,
          downAt: Date.now(),
          movedAt: null,
          allowLeft: mode === 'both',
        };
      })
      .onTouchesMove((event, manager) => {
        const point = event.allTouches[0];
        if (!point || event.numberOfTouches > 1) {
          manager.fail();
          return;
        }
        const start = touch.value;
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
          start.allowLeft,
        );
        if (decision !== 'wait') {
          runOnJS(trace)(
            `手势 判定 ${decision} dx=${dx.toFixed(1)} dy=${dy.toFixed(1)}`,
          );
        }
        if (decision === 'right' || decision === 'left') {
          direction.value = decision === 'right' ? 1 : -1;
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
          sign *
          Math.min(Math.max(event.translationX * sign, 0), widthValue.value);
      })
      .onFinalize((event, success) => {
        runOnJS(trace)(
          `手势 结束 success=${success} state=${event.state} tx=${event.translationX.toFixed(0)}`,
        );
      })
      .onEnd((event, success) => {
        const total = widthValue.value;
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
    defaultMode,
    sourceKey,
    destinationKey,
    onCommit,
    translateX,
    widthValue,
    source,
    destination,
    overrides,
    touch,
    direction,
  ]);

  /**
   * 出栈完成后清理。三个值在 UI 线程同一帧内改，避免上一页先归位、
   * 当前页还没卸载时闪一帧。
   */
  const reset = useMemo(
    () => () => {
      runOnUI(() => {
        'worklet';
        source.value = null;
        destination.value = null;
        translateX.value = 0;
      })();
    },
    [source, destination, translateX],
  );
  return { gesture, state, reset };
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
