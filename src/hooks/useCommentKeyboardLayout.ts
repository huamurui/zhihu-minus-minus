import { Keyboard } from 'react-native';
import {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useKeyboardOverlap } from './useKeyboardOverlap';

/** Position the composer against the keyboard top in the page's coordinates. */
export function useCommentKeyboardLayout(bottomInset: number) {
  const keyboardOverlap = useSharedValue(0);
  const keyboardVisible = useSharedValue(Keyboard.metrics() !== undefined);
  const { containerRef, onContainerLayout } = useKeyboardOverlap({
    onVisibleChange: (visible) => {
      keyboardVisible.value = visible;
    },
    onOverlapChange: ({ overlap, duration }) => {
      keyboardOverlap.value =
        duration > 0 ? withTiming(overlap, { duration }) : overlap;
    },
  });

  const inputBarAnimatedStyle = useAnimatedStyle(() => ({
    bottom: keyboardOverlap.value,
    paddingBottom: keyboardVisible.value
      ? 12
      : bottomInset > 0
        ? bottomInset
        : 12,
  }));

  return { containerRef, onContainerLayout, inputBarAnimatedStyle };
}
