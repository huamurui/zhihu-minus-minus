import { Platform, ToastAndroid } from 'react-native';
import { type ToastAction, useToastStore } from '@/store/useToastStore';

const DURATION_MS = { short: 2000, long: 3500 } as const;

/** Android 普通提示由系统显示，带操作按钮的提示由应用承载。 */
export const showToast = (
  message: string,
  duration: keyof typeof DURATION_MS = 'short',
  action?: ToastAction,
) => {
  if (Platform.OS === 'android' && !action) {
    useToastStore.getState().dismiss();
    showSystemToast(message, duration);
    return;
  }
  useToastStore.getState().show(message, DURATION_MS[duration], action);
};

/** 原生图片预览窗口会遮住应用内浮层。 */
export const showSystemToast = (
  message: string,
  duration: keyof typeof DURATION_MS = 'short',
) =>
  ToastAndroid.show(
    message,
    duration === 'long' ? ToastAndroid.LONG : ToastAndroid.SHORT,
  );
