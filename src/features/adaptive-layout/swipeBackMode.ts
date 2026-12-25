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
};

export const SwipeContext = createContext<SwipeState | null>(null);

/** 页面向页面栈上报自己的滑动返回模式。 */
export const SwipeModeContext = createContext<
  ((routeKey: string, mode: SwipeBackMode | undefined) => void) | null
>(null);

/**
 * 页面声明自己的滑动返回模式，例如回答页只在打开的那篇回答上允许右滑返回。
 * 传 undefined 时使用按路由名给出的默认值。
 */
export function useSwipeBackMode(mode: SwipeBackMode | undefined) {
  const report = useContext(SwipeModeContext);
  const routeKey = useContext(PaneContext)?.routeKey;
  useEffect(() => {
    if (!report || !routeKey) return;
    report(routeKey, mode);
    return () => report(routeKey, undefined);
  }, [report, routeKey, mode]);
}
