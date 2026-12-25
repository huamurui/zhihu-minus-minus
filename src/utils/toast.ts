import { type ToastAction, useToastStore } from '@/store/useToastStore';

const DURATION_MS = { short: 2000, long: 3500 } as const;

/** 应用自己画的提示，外观见 AppToastHost；不用系统提示，各家手机样子不一样。 */
export const showToast = (
  message: string,
  duration: keyof typeof DURATION_MS = 'short',
  action?: ToastAction,
) => useToastStore.getState().show(message, DURATION_MS[duration], action);
