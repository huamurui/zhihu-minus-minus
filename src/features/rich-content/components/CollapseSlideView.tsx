import type { ReactNode } from 'react';
import { Animated, type StyleProp, View, type ViewStyle } from 'react-native';
import { type CollapseSlide, useSlideTransform } from './collapseMotion';

/** 跟着展开和收起一起滑动的一块内容；静止时位移为 0。 */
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
  const { base, moving } = useSlideTransform(slide, ratio);
  return (
    <View
      testID={testID && `${testID}-base`}
      collapsable={false}
      style={[style, { transform: [{ translateY: base }] }]}
    >
      <Animated.View
        testID={testID}
        collapsable={false}
        style={[style, { transform: [{ translateY: moving }] }]}
      >
        {children}
      </Animated.View>
    </View>
  );
}
