import { createContext, useContext, useEffect } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import type { SwipeBackMode } from './edgeSwipe';
import { PaneContext } from './PaneContext';

// 页面只依赖这个轻量文件声明模式，不直接引入手势和动画库。
export type SwipeState = {
  translateX: SharedValue<number>;
  width: SharedValue<number>;
  source: SharedValue<string | null>;
  destination: SharedValue<string | null>;
  /** 页面自己声明的模式，按页面 key 存，覆盖按路由名给出的默认值。 */
  overrides: SharedValue<Record<string, SwipeBackMode>>;
};

export const SwipeContext = createContext<SwipeState | null>(null);

/**
 * 页面声明自己的滑动返回模式，例如回答页只在第一篇回答时允许右滑返回。
 * 传 undefined 时使用按路由名给出的默认值。
 */
export function useSwipeBackMode(mode: SwipeBackMode | undefined) {
  const swipe = useContext(SwipeContext);
  const routeKey = useContext(PaneContext)?.routeKey;
  useEffect(() => {
    if (!swipe || !routeKey || !mode) return;
    const overrides = swipe.overrides;
    overrides.modify((current) => {
      'worklet';
      return { ...current, [routeKey]: mode };
    });
    return () => {
      overrides.modify((current) => {
        'worklet';
        const next = { ...current };
        delete next[routeKey];
        return next;
      });
    };
  }, [swipe, routeKey, mode]);
}
