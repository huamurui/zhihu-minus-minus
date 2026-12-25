import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useEvent, useSharedValue } from 'react-native-reanimated';
import {
  type PullRefreshNativeEvent,
  PullRefreshNativeView,
} from '@/modules/pull-refresh';
import { useSettingsStore } from '@/store/useSettingsStore';
import { PullIndicator } from './PullIndicator';
import type { PullToRefreshProps } from './PullToRefresh.types';

const PULL_THRESHOLD = 76;
const MAX_PULL_DISTANCE = 128;
const REFRESH_HOLD_DISTANCE = 68;
/** Below the status bar the gap only has to hold the ring. */
const INSET_HOLD_DISTANCE = 44;

const AnimatedPullRefreshNativeView = Animated.createAnimatedComponent(
  PullRefreshNativeView,
);

export function PullToRefresh({
  children,
  enabled = true,
  indicatorTop,
  gapAbove,
  gapBelow,
  topInset = 0,
  gapColor,
  pullOffset,
  onRefresh,
  refreshing,
  backgroundColor,
  indicatorColor,
  indicatorTrackColor,
}: PullToRefreshProps) {
  const hapticsEnabled = useSettingsStore(
    (state) => state.enableHapticFeedback,
  );
  const holdDistance =
    topInset > 0 ? topInset + INSET_HOLD_DISTANCE : REFRESH_HOLD_DISTANCE;
  const extraDistance = holdDistance - REFRESH_HOLD_DISTANCE;
  const threshold = PULL_THRESHOLD + extraDistance;
  const maxPullDistance = MAX_PULL_DISTANCE + extraDistance;
  // The part of the gap below the status bar, where the ring sits.
  const pullDistance = useSharedValue(0);
  const armed = useSharedValue(false);

  const pullHandler = useEvent<PullRefreshNativeEvent>(
    (event) => {
      'worklet';
      if (!event.eventName.endsWith('onPull')) return;
      if (event.dragging) armed.value = event.offset >= threshold;
      pullDistance.value = Math.max(0, event.offset - topInset);
      if (pullOffset) pullOffset.value = event.offset;
    },
    ['onPull'],
    // Rotation changes the inset the handler closes over.
    topInset > 0,
  );

  const handleRefreshTriggered = useCallback(() => {
    void onRefresh();
  }, [onRefresh]);

  return (
    <View style={[styles.root, { backgroundColor }]}>
      <PullIndicator
        distance={pullDistance}
        threshold={threshold - topInset}
        armed={armed}
        refreshing={refreshing}
        top={indicatorTop + topInset}
        gapAbove={gapAbove}
        gapBelow={gapBelow}
        color={indicatorColor}
        trackColor={indicatorTrackColor}
      />

      <AnimatedPullRefreshNativeView
        enabled={enabled}
        hapticsEnabled={hapticsEnabled}
        holdDistance={holdDistance}
        maxPullDistance={maxPullDistance}
        onPull={pullHandler}
        onRefreshTriggered={handleRefreshTriggered}
        refreshing={refreshing}
        style={[styles.content, { backgroundColor }]}
        threshold={threshold}
      >
        <View collapsable={false} style={styles.content}>
          {gapColor ? (
            <View
              style={[
                styles.gap,
                {
                  top: -maxPullDistance,
                  height: maxPullDistance,
                  backgroundColor: gapColor,
                },
              ]}
            />
          ) : null}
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
  gap: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
