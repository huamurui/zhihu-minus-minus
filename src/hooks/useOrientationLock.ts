import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';
import { useSettingsStore } from '@/store/useSettingsStore';

/** 按「禁止横屏」设置锁定或放开方向。全屏看视频会临时改方向，离开时也用它恢复。 */
export function applyOrientationSetting(): void {
  const { lockPortrait } = useSettingsStore.getState();
  ScreenOrientation.lockAsync(
    lockPortrait
      ? ScreenOrientation.OrientationLock.PORTRAIT_UP
      : ScreenOrientation.OrientationLock.DEFAULT,
  ).catch(() => {
    console.warn('Failed to update the screen orientation lock');
  });
}

/**
 * 默认跟随系统旋转；打开「禁止横屏」后固定竖屏，切换立即生效。
 * Android 16 起，平板和展开的折叠屏会忽略应用的方向锁定。
 */
export function useOrientationLock(): void {
  const lockPortrait = useSettingsStore((state) => state.lockPortrait);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 设置一变就重新锁定。
  useEffect(applyOrientationSetting, [lockPortrait]);
}
