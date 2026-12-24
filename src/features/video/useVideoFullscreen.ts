import * as ScreenOrientation from 'expo-screen-orientation';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler, useWindowDimensions } from 'react-native';
import { applyOrientationSetting } from '@/hooks/useOrientationLock';

/** 平板和展开的折叠屏本来就够大，系统也不理会应用的方向锁定。 */
const LARGE_SCREEN = 600;

function lock(orientation: ScreenOrientation.OrientationLock): void {
  ScreenOrientation.lockAsync(orientation).catch(() => {
    console.warn('Failed to rotate the video');
  });
}

/** 全屏就是把手机转成横屏。用户自己转过来的也算，返回时先回到竖屏。 */
export function useVideoFullscreen() {
  const { width, height } = useWindowDimensions();
  const available = Math.min(width, height) < LARGE_SCREEN;
  const fullscreen = available && width > height;
  const changed = useRef(false);

  const setFullscreen = useCallback((next: boolean) => {
    changed.current = true;
    lock(
      next
        ? ScreenOrientation.OrientationLock.LANDSCAPE
        : ScreenOrientation.OrientationLock.PORTRAIT_UP,
    );
  }, []);

  useEffect(() => {
    if (!fullscreen) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        setFullscreen(false);
        return true;
      },
    );
    return () => subscription.remove();
  }, [fullscreen, setFullscreen]);

  useEffect(
    () => () => {
      if (changed.current) applyOrientationSetting();
    },
    [],
  );

  return { available, fullscreen, setFullscreen };
}
