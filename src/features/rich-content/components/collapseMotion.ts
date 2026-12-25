import { createContext, useMemo, useState } from 'react';
import { Animated, type ViewInstance } from 'react-native';

/** 收起或展开时，正文后面的内容正从旧位置滑到新位置。 */
export interface CollapseSlide {
  /** 开始时离最终位置多远；正数表示在下面。 */
  from: number;
  /** 一共要移动多少。 */
  travel: number;
  /** 已经移动了多少，从 0 到 `travel`。 */
  progress: Animated.Value;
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

/**
 * 一个视图的位移，分成两个属性：`top` 随新布局一起提交，`transform` 由原生动画驱动，
 * 相加才是实际位移。
 *
 * Android 上，一个视图做过原生动画后，最后的 transform 会一直盖住 React 之后给它的
 * 值，直到视图销毁（SurfaceMountingManager 的 tagToSynchronousMountProps）。所以它
 * 停在哪就留在哪，由 `top` 抵消，不能指望把它设回 0。
 *
 * 两个属性要放在同一个视图上。拆到父子两个视图，画面一样，但父视图的范围会偏开，
 * 里面的链接、图片和选字就点不到了。
 */
export function useSlideTransform(
  slide: CollapseSlide | null,
  ratio = 1,
): {
  top: number;
  transform: [{ translateY: number | Animated.AnimatedAddition }];
} {
  // Where the inner view was left by earlier slides.
  const [state, setState] = useState({ slide, ratio, rest: 0 });
  let current = state;
  if (state.slide !== slide) {
    current = {
      slide,
      ratio,
      rest: state.rest + (state.slide ? state.slide.travel * state.ratio : 0),
    };
    setState(current);
  }
  const { rest, ratio: scale } = current;
  return useMemo(
    () =>
      slide
        ? {
            top: slide.from * scale - rest,
            transform: [
              {
                translateY: Animated.add(
                  Animated.multiply(slide.progress, scale),
                  rest,
                ),
              },
            ],
          }
        : { top: rest === 0 ? 0 : -rest, transform: [{ translateY: rest }] },
    [rest, scale, slide],
  );
}
