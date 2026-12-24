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
 * 把位移拆成两层：`base` 放在外层，随新布局一起提交；`moving` 放在内层，由原生
 * 动画驱动。两层相加才是实际位移。
 *
 * Android 上，一个视图做过原生动画后，最后的值会一直盖住 React 之后给它的值，直到
 * 视图销毁（SurfaceMountingManager 的 tagToSynchronousMountProps）。所以内层停在哪
 * 就留在哪，由外层抵消，不能指望把它设回 0。
 */
export function useSlideTransform(
  slide: CollapseSlide | null,
  ratio = 1,
): { base: number; moving: number | Animated.AnimatedAddition } {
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
            base: slide.from * scale - rest,
            moving: Animated.add(
              Animated.multiply(slide.progress, scale),
              rest,
            ),
          }
        : { base: rest === 0 ? 0 : -rest, moving: rest },
    [rest, scale, slide],
  );
}
