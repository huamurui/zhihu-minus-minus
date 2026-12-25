import { useEffect } from 'react';
import { create } from 'zustand';

const useImmersiveCount = create<{ count: number }>(() => ({ count: 0 }));

/**
 * 整页都是画面的页面（例如视频播放）在前台时调用。全局的状态栏、导航栏
 * 淡出层会让开，不然黑底上下各有一道跟随主题的白边。
 */
export function useImmersiveScreen(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    useImmersiveCount.setState(({ count }) => ({ count: count + 1 }));
    return () =>
      useImmersiveCount.setState(({ count }) => ({ count: count - 1 }));
  }, [active]);
}

export function useIsImmersive(): boolean {
  return useImmersiveCount((state) => state.count > 0);
}
