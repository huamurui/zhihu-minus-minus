import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import {
  getPullIndicatorState,
  PULL_INDICATOR_SIZE,
} from '@/utils/pullIndicator';

const SIZE = PULL_INDICATOR_SIZE;
const STROKE_WIDTH = 2.5;
const RADIUS = (SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface PullIndicatorProps {
  /** How far the list has moved down, in points. */
  distance: SharedValue<number>;
  threshold: number;
  /** Whether the last drag went far enough to refresh. */
  armed: SharedValue<boolean>;
  refreshing: boolean;
  /** Top edge of the list at rest. */
  top: number;
  /** Left empty at rest, above that edge and below it. */
  gapAbove?: number;
  gapBelow?: number;
  color: string;
  trackColor: string;
}

/** Same look as ThemedLoadingIndicator, drawn by the finger while pulling. */
export function PullIndicator({
  distance,
  threshold,
  armed,
  refreshing,
  top,
  gapAbove = 0,
  gapBelow = 0,
  color,
  trackColor,
}: PullIndicatorProps) {
  const refreshingValue = useSharedValue(refreshing);
  const spin = useSharedValue(0);
  const loadingProgress = useSharedValue(refreshing ? 1 : 0);

  useEffect(() => {
    refreshingValue.value = refreshing;
    if (!refreshing) {
      // Stops where it is and fades out as the list moves back.
      cancelAnimation(spin);
      loadingProgress.value = withTiming(0, { duration: 180 });
      return;
    }
    // A refresh can also start without a drag; it ends the same way.
    armed.value = true;
    loadingProgress.value = withTiming(1, { duration: 180 });
    spin.value = 0;
    spin.value = withRepeat(
      withTiming(360, { duration: 850, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(spin);
  }, [armed, refreshing, refreshingValue, spin, loadingProgress]);

  const ringStyle = useAnimatedStyle(() => {
    const state = getPullIndicatorState(
      distance.value,
      threshold,
      refreshingValue.value || armed.value,
      spin.value,
      gapAbove,
      gapBelow,
    );
    return {
      opacity: state.opacity,
      transform: [
        { translateY: state.translateY },
        { scale: state.scale },
        { rotate: `${state.rotation}deg` },
      ],
    };
  });
  const arcProps = useAnimatedProps(() => {
    const { arc } = getPullIndicatorState(
      distance.value,
      threshold,
      refreshingValue.value || armed.value,
      0,
      0,
      0,
      loadingProgress.value,
    );
    return { strokeDashoffset: CIRCUMFERENCE * (1 - arc) };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.indicator, { top }, ringStyle]}
    >
      <Svg width={SIZE} height={SIZE}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke={trackColor}
          strokeWidth={STROKE_WIDTH}
        />
        <AnimatedCircle
          animatedProps={arcProps}
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke={color}
          strokeDasharray={[CIRCUMFERENCE, CIRCUMFERENCE]}
          strokeLinecap="round"
          strokeWidth={STROKE_WIDTH}
        />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  indicator: {
    position: 'absolute',
    alignSelf: 'center',
    width: SIZE,
    height: SIZE,
    zIndex: 2,
  },
});
