import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Text, useThemeColor, View } from '@/components/Themed';

/** Height of a card without its gap; only decides how many to draw. */
const CARD_HEIGHT = 90;

/** Stands in for the daily list, with the same rows at the same places. */
export function DailyListSkeleton({
  height,
  cardGap,
}: {
  /** Height to fill, so that the cards reach the bottom of the screen. */
  height: number;
  cardGap: number;
}) {
  const backgroundColor = useThemeColor({}, 'border');
  const opacity = useSharedValue(0.3);
  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.7, { duration: 800 }),
        withTiming(0.3, { duration: 800 }),
      ),
      -1,
    );
  }, [opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const count = Math.ceil(height / (CARD_HEIGHT + cardGap));

  return (
    <View
      testID="daily-skeleton"
      className="bg-transparent"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="正在加载"
    >
      <View
        testID="daily-skeleton-date"
        className="justify-center bg-transparent"
      >
        {/* A blank date line, so the row is exactly as high as a real one. */}
        <Text className="p-4 text-sm font-semibold"> </Text>
        <Animated.View style={[styles.date, { backgroundColor }, pulse]} />
      </View>
      {Array.from({ length: count }, (_, index) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: 占位卡片没有内容，数量也只随屏幕高度变。
          key={index}
          testID="daily-skeleton-card"
          type="surface"
          className="flex-row mx-3 p-3 rounded-xl"
          style={{ marginBottom: cardGap }}
        >
          <View className="w-20 h-20 rounded-lg overflow-hidden bg-transparent">
            <Animated.View style={[styles.image, { backgroundColor }, pulse]} />
          </View>
          <View className="flex-1 ml-3 justify-center bg-transparent">
            <Animated.View style={[styles.title, { backgroundColor }, pulse]} />
            <Animated.View
              style={[
                styles.title,
                styles.lastTitleLine,
                { backgroundColor },
                pulse,
              ]}
            />
            <Animated.View style={[styles.hint, { backgroundColor }, pulse]} />
          </View>
        </View>
      ))}
    </View>
  );
}

// The bars stand where the date, a two-line title and the hint will be. The
// card gets its size from the same classes as a real one.
const styles = StyleSheet.create({
  date: {
    position: 'absolute',
    left: 14,
    width: 44,
    height: 12,
    borderRadius: 4,
  },
  image: { flex: 1 },
  title: { width: '96%', height: 14, borderRadius: 4, marginVertical: 4 },
  lastTitleLine: { width: '60%' },
  hint: { width: '40%', height: 10, borderRadius: 4, marginTop: 7 },
});
