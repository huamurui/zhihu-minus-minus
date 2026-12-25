import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useThemeColor, View } from '@/components/Themed';

const IMAGE_SIZE = 80;
const CARD_PADDING = 12;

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
  const count = Math.ceil(height / (IMAGE_SIZE + CARD_PADDING * 2 + cardGap));

  return (
    <View
      testID="daily-skeleton"
      className="bg-transparent"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="正在加载"
    >
      <View testID="daily-skeleton-date" className="p-4 bg-transparent">
        <View className="h-5 justify-center bg-transparent">
          <Animated.View style={[styles.date, { backgroundColor }, pulse]} />
        </View>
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
          <Animated.View style={[styles.image, { backgroundColor }, pulse]} />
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

// Each bar keeps the line height of the text it stands for: 24 for a title
// line and 16 for the hint.
const styles = StyleSheet.create({
  date: { width: 44, height: 14, borderRadius: 4 },
  image: { width: IMAGE_SIZE, height: IMAGE_SIZE, borderRadius: 8 },
  title: { width: '96%', height: 16, borderRadius: 4, marginVertical: 4 },
  lastTitleLine: { width: '60%' },
  hint: { width: '40%', height: 12, borderRadius: 4, marginTop: 8 },
});
