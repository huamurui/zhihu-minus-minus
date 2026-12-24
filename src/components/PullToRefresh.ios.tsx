import { useCallback, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useEvent,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  PULL_HAPTIC_TICK_POSITIONS,
  type PullRefreshNativeEvent,
  PullRefreshNativeView,
} from '@/modules/pull-refresh';
import { useSettingsStore } from '@/store/useSettingsStore';
import { PullIndicator } from './PullIndicator';
import type { PullToRefreshProps } from './PullToRefresh.types';

const PULL_THRESHOLD = 76;
const MAX_PULL_DISTANCE = 128;
const REFRESH_HOLD_DISTANCE = 68;
// Same as holdDuration and resetDuration in PullRefreshView.swift.
const HOLD_DURATION = 160;
const RESET_DURATION = 220;

const AnimatedPullRefreshNativeView = Animated.createAnimatedComponent(
  PullRefreshNativeView,
);

export function PullToRefresh({
  children,
  enabled = true,
  indicatorTop,
  gapAbove,
  gapBelow,
  onRefresh,
  refreshing,
  backgroundColor,
  indicatorColor,
  indicatorTrackColor,
}: PullToRefreshProps) {
  const hapticsEnabled = useSettingsStore(
    (state) => state.enableHapticFeedback,
  );
  const pullDistance = useSharedValue(0);
  const armed = useSharedValue(false);

  const pullHandler = useEvent<PullRefreshNativeEvent>(
    (event) => {
      'worklet';
      if (!event.eventName.endsWith('onPull')) return;
      if (event.dragging) {
        armed.value = event.offset >= PULL_THRESHOLD;
        pullDistance.value = event.offset;
        return;
      }
      // The view reports only where the list will end up, then glides there.
      pullDistance.value = withTiming(event.offset, {
        duration: event.offset === 0 ? RESET_DURATION : HOLD_DURATION,
      });
    },
    ['onPull'],
  );

  // A list that mounts while refreshing can miss the only event.
  useEffect(() => {
    if (!refreshing) return;
    pullDistance.value = withTiming(REFRESH_HOLD_DISTANCE, {
      duration: HOLD_DURATION,
    });
  }, [pullDistance, refreshing]);

  const handleRefreshTriggered = useCallback(() => {
    void onRefresh();
  }, [onRefresh]);

  return (
    <View style={[styles.root, { backgroundColor }]}>
      <PullIndicator
        distance={pullDistance}
        threshold={PULL_THRESHOLD}
        armed={armed}
        refreshing={refreshing}
        top={indicatorTop}
        gapAbove={gapAbove}
        gapBelow={gapBelow}
        color={indicatorColor}
        trackColor={indicatorTrackColor}
      />

      <AnimatedPullRefreshNativeView
        enabled={enabled}
        hapticsEnabled={hapticsEnabled}
        hapticTickPositions={PULL_HAPTIC_TICK_POSITIONS}
        holdDistance={REFRESH_HOLD_DISTANCE}
        maxPullDistance={MAX_PULL_DISTANCE}
        onPull={pullHandler}
        onRefreshTriggered={handleRefreshTriggered}
        refreshing={refreshing}
        style={[styles.content, { backgroundColor }]}
        threshold={PULL_THRESHOLD}
      >
        <View collapsable={false} style={styles.content}>
          {children}
        </View>
      </AnimatedPullRefreshNativeView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  content: {
    flex: 1,
  },
});
