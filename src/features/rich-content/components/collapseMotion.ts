import { createContext } from 'react';
import type { Animated, ViewInstance } from 'react-native';

/** 收起或展开时，正文后面的内容正从旧位置滑到新位置。 */
export interface CollapseSlide {
  /** 离最终位置还有多远；正数表示还在下面。 */
  offset: Animated.Value;
  /** 开始时比最终位置低多少，正文要多露出这么一截。 */
  reserve: number;
}

export interface CollapseMotion {
  /** 静止时为 null，正文按普通样式排。 */
  slide: CollapseSlide | null;
  /** 正文露出来的那块区域，用来量它的底边在哪。 */
  viewportRef?: (view: ViewInstance | null) => void;
}

/** 由列表里的回答卡片提供；没有提供时，展开和收起直接切换。 */
export const CollapseMotionContext = createContext<CollapseMotion>({
  slide: null,
});
