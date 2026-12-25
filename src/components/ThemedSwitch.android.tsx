import { useEffect } from 'react';
import { Pressable, StyleSheet, type SwitchProps } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useRuntimeThemeColors } from '@/components/Themed';

const TRACK_WIDTH = 44;
const TRACK_HEIGHT = 26;
const THUMB_SIZE = 20;
const THUMB_GAP = (TRACK_HEIGHT - THUMB_SIZE) / 2;
const THUMB_TRAVEL = TRACK_WIDTH - THUMB_SIZE - THUMB_GAP * 2;

/**
 * 安卓原生开关的圆钮还在滑，轨道颜色已经变完。这里自己画，
 * 圆钮位置、圆钮颜色和轨道颜色用同一个进度。iOS 仍用系统开关。
 */
export function ThemedSwitch({
  value = false,
  onValueChange,
  disabled,
  style,
  testID,
  accessibilityLabel,
  accessibilityHint,
}: SwitchProps) {
  const colors = useRuntimeThemeColors();
  const checked = Boolean(value);
  const progress = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(checked ? 1 : 0, { duration: 180 });
  }, [checked, progress]);

  // 关闭时淡一些，不要比打开的更显眼。
  const trackOff = `${colors.textTertiary}73`;
  const trackOn = colors.primary;
  const thumbOn = colors.onPrimary;
  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [trackOff, trackOn],
    ),
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      ['#ffffff', thumbOn],
    ),
    transform: [{ translateX: progress.value * THUMB_TRAVEL }],
  }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked, disabled: Boolean(disabled) }}
      disabled={Boolean(disabled)}
      hitSlop={{ top: 11, bottom: 11, left: 8, right: 8 }}
      onPress={() => void onValueChange?.(!checked)}
      style={[disabled ? styles.disabled : null, style]}
    >
      <Animated.View style={[styles.track, trackStyle]}>
        <Animated.View style={[styles.thumb, thumbStyle]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  disabled: { opacity: 0.45 },
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    padding: THUMB_GAP,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
  },
});
