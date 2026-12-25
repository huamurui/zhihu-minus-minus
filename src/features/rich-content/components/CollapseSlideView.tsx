import type { ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { type CollapseSlide, useSlideTransform } from './collapseMotion';

/**
 * 跟着展开和收起一起滑动的一块内容；静止时位移为 0。
 * 滑动时不接点击：连点的第二下会落在刚滑过来的按钮或链接上。拖动列表不受影响。
 */
export function CollapseSlideView({
  slide,
  ratio,
  testID,
  style,
  children,
}: {
  slide: CollapseSlide | null;
  /** 位移是 `slide` 的几倍，默认一样多。 */
  ratio?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const offset = useSlideTransform(slide, ratio);
  return (
    <Animated.View
      testID={testID}
      collapsable={false}
      pointerEvents={slide ? 'none' : 'auto'}
      style={[style, offset]}
    >
      {children}
    </Animated.View>
  );
}
