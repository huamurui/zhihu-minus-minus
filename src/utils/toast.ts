import { ToastAndroid } from 'react-native';
import { type ToastAction, useToastStore } from '@/store/useToastStore';

const DURATION_MS = { short: 2000, long: 3500 } as const;

/** 应用自己画的提示，外观见 AppToastHost；不用系统提示，各家手机样子不一样。 */
export const showToast = (
  message: string,
  duration: keyof typeof DURATION_MS = 'short',
  action?: ToastAction,
) => useToastStore.getState().show(message, DURATION_MS[duration], action);

/**
 * Android 系统自己的提示，画在所有窗口上面。只给盖住整个应用的原生窗口用：
 * AppToastHost 画的提示会被它挡住。
 */
export const showSystemToast = (message: string) =>
  ToastAndroid.show(message, ToastAndroid.SHORT);
