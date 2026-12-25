import { type Ref, useImperativeHandle, useRef } from 'react';
import {
  ScrollView,
  type ScrollViewInstance,
  type ScrollViewProps,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useKeyboardOverlap } from '@/hooks/useKeyboardOverlap';

/** Room for the rest of the touched line and a little of the next one. */
const TOUCH_CLEARANCE = 40;

/**
 * A page of text fields that the keyboard never covers. The scroll view ends at
 * the keyboard, and the line that was tapped moves above it. Android follows the
 * caret while typing, but not when the keyboard opens over it.
 */
export function KeyboardScrollView({
  ref,
  children,
  ...props
}: ScrollViewProps & { ref?: Ref<ScrollViewInstance> }) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  useImperativeHandle(ref, () => scrollRef.current as ScrollViewInstance, []);
  const overlap = useSharedValue(0);
  const offset = useRef(0);
  const touchY = useRef<number | null>(null);
  // Scrolling has to wait until the scroll view is shorter: before that the
  // position is limited to the old end of the content.
  const pendingOffset = useRef<number | null>(null);

  const { containerRef, onContainerLayout } = useKeyboardOverlap({
    onOverlapChange: (change) => {
      overlap.value =
        change.duration > 0
          ? withTiming(change.overlap, { duration: change.duration })
          : change.overlap;
      const hidden =
        change.keyboardTop === undefined || touchY.current === null
          ? 0
          : touchY.current + TOUCH_CLEARANCE - change.keyboardTop;
      touchY.current = null;
      if (hidden > 0) pendingOffset.current = offset.current + hidden;
      else if (change.overlap === 0) pendingOffset.current = null;
    },
  });
  const safeAreaStyle = useAnimatedStyle(() => ({
    paddingBottom: overlap.value,
  }));

  return (
    <View ref={containerRef} style={styles.fill} onLayout={onContainerLayout}>
      <Animated.View
        testID="keyboard-safe-area"
        style={[styles.fill, safeAreaStyle]}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          {...props}
          ref={scrollRef}
          onScroll={(event) => {
            offset.current = event.nativeEvent.contentOffset.y;
            if (
              pendingOffset.current !== null &&
              Math.abs(offset.current - pendingOffset.current) < 1
            )
              pendingOffset.current = null;
            props.onScroll?.(event);
          }}
          onScrollBeginDrag={(event) => {
            touchY.current = null;
            pendingOffset.current = null;
            props.onScrollBeginDrag?.(event);
          }}
          onTouchEnd={(event) => {
            touchY.current = event.nativeEvent.pageY;
            props.onTouchEnd?.(event);
          }}
          onContentSizeChange={(width, height) => {
            // Writing has started, and the system follows the caret from here.
            pendingOffset.current = null;
            props.onContentSizeChange?.(width, height);
          }}
          onLayout={(event) => {
            // Kept until it gets there: iOS shortens the view over many frames.
            if (pendingOffset.current !== null)
              scrollRef.current?.scrollTo({
                y: pendingOffset.current,
                animated: true,
              });
            props.onLayout?.(event);
          }}
        >
          {children}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
