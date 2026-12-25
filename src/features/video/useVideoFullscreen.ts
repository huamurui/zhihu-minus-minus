import * as ScreenOrientation from 'expo-screen-orientation';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler, Dimensions, useWindowDimensions } from 'react-native';
import { applyOrientationSetting } from '@/hooks/useOrientationLock';

/** 平板和展开的折叠屏本来就够大，系统也不理会应用的方向锁定。 */
const LARGE_SCREEN = 600;

/** 分屏和小窗里系统不理会方向锁定；窗口可能是横的，但不是转过来的。 */
const MIN_SCREEN_SHARE = 0.75;

function lock(orientation: ScreenOrientation.OrientationLock): void {
  ScreenOrientation.lockAsync(orientation).catch(() => {
    console.warn('Failed to rotate the video');
  });
}

/** 全屏就是把手机转成横屏。用户自己转过来的也算，返回时先回到竖屏。 */
export function useVideoFullscreen(focused: boolean) {
  const { width, height } = useWindowDimensions();
  const screen = Dimensions.get('screen');
  const available =
    Math.min(width, height) < LARGE_SCREEN &&
    width * height >= screen.width * screen.height * MIN_SCREEN_SHARE;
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
    if (!fullscreen || !focused) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        setFullscreen(false);
        return true;
      },
    );
    return () => subscription.remove();
  }, [focused, fullscreen, setFullscreen]);

  // 离开或被别的页面盖住时，把方向还给设置。
  useEffect(() => {
    if (!focused) return;
    return () => {
      if (changed.current) applyOrientationSetting();
      changed.current = false;
    };
  }, [focused]);

  return { available, fullscreen, setFullscreen };
}
