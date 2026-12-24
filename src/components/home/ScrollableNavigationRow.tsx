import { type ReactNode, useEffect, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { type SharedValue } from 'react-native-reanimated';
import { useTabStripFollow } from '@/hooks/useTabStripFollow';

const TOP_TAB_WIDTH = 54;
const BOTTOM_ITEM_MIN_WIDTH = 64;
/**
 * 内容只比视口宽出这么多时视为放得下。容器的 hairline 边框会让视口比内容窄
 * 不到 1px，若因此允许横向滚动，点按时手指稍有横移就被 ScrollView 当作拖动
 * 截走，按钮收不到点击。
 */
const FIT_TOLERANCE = 2;

/** Reserve room for actual controls before adding the usual chrome margins. */
export function getHomeNavigationMetrics(
  paneWidth: number,
  bottomCount: number,
) {
  const width = Math.max(0, paneWidth);
  const topRoom = Math.max(0, (width - TOP_TAB_WIDTH) / 2);
  const topPadding = Math.min(8, topRoom);
  const topInset = Math.min(16, Math.max(0, topRoom - topPadding));
  const bottomViewportWidth = Math.min(width, Math.max(44, width - 40), 500);
  const bottomContentWidth = Math.max(
    bottomViewportWidth,
    bottomCount * BOTTOM_ITEM_MIN_WIDTH,
  );
  const bottomItemWidth = bottomContentWidth / Math.max(1, bottomCount);
  return {
    topInset,
    topPadding,
    bottomViewportWidth,
    bottomContentWidth,
    bottomItemWidth,
    bottomButtonWidth: bottomItemWidth - 20,
  };
}

interface ScrollableNavigationRowProps {
  children: ReactNode;
  contentWidth: number;
  itemCount: number;
  itemWidth: number;
  /** 相邻两项左边缘的距离。 */
  itemStride: number;
  /** 第一项左边留的空。 */
  itemInset?: number;
  /** 选中到第几项，带小数，跟着翻页手势走。 */
  progress: SharedValue<number>;
  testID: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/** Keep full-size controls reachable without squeezing them to the pane width. */
export function ScrollableNavigationRow({
  children,
  contentWidth,
  itemCount,
  itemWidth,
  itemStride,
  itemInset = 0,
  progress,
  testID,
  style,
  contentStyle,
}: ScrollableNavigationRowProps) {
  const [viewportWidth, setViewportWidth] = useState(0);
  const rowWidth = Math.max(contentWidth, viewportWidth);
  const {
    scrollRef,
    onScroll,
    setViewportWidth: setStripViewport,
    setContentWidth,
    setTabLayout,
  } = useTabStripFollow(progress, itemCount);

  useEffect(() => {
    for (let index = 0; index < itemCount; index += 1) {
      setTabLayout(index, itemInset + index * itemStride, itemWidth);
    }
    setContentWidth(rowWidth);
    setStripViewport(viewportWidth);
  }, [
    itemCount,
    itemInset,
    itemStride,
    itemWidth,
    rowWidth,
    setContentWidth,
    setStripViewport,
    setTabLayout,
    viewportWidth,
  ]);

  return (
    <Animated.ScrollView
      ref={scrollRef}
      testID={testID}
      horizontal
      // 放得下时不滚动，横移的点按才不会被当成拖动。
      scrollEnabled={
        viewportWidth > 0 && contentWidth - viewportWidth > FIT_TOLERANCE
      }
      directionalLockEnabled
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      bounces={false}
      style={[styles.viewport, style]}
      onLayout={({ nativeEvent: { layout } }) => setViewportWidth(layout.width)}
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      <View style={[styles.content, { width: rowWidth }, contentStyle]}>
        {children}
      </View>
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1, minWidth: 0 },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    backgroundColor: 'transparent',
  },
});
