import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';
import { useSettingsStore } from '@/store/useSettingsStore';

/**
 * 默认跟随系统旋转；打开「禁止横屏」后固定竖屏，切换立即生效。
 * Android 16 起，平板和展开的折叠屏会忽略应用的方向锁定。
 */
export function useOrientationLock(): void {
  const lockPortrait = useSettingsStore((state) => state.lockPortrait);
  useEffect(() => {
    ScreenOrientation.lockAsync(
      lockPortrait
        ? ScreenOrientation.OrientationLock.PORTRAIT_UP
        : ScreenOrientation.OrientationLock.DEFAULT,
    ).catch(() => {
      console.warn('Failed to update the screen orientation lock');
    });
  }, [lockPortrait]);
}
