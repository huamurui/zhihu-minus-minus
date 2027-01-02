import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export interface PredictiveBackEvent {
  phase: 'commit' | 'finish';
  routeKey: string;
  gestureId: number;
}

type Listener = (event: PredictiveBackEvent) => void;

interface PredictiveBackModule {
  setSlideEnabled?(enabled: boolean): void;
  setTarget(routeKey: string | null): void;
  setBackHandlerEnabled(enabled: boolean, allowHomePreview: boolean): void;
  releaseSurface?(gestureId: number): void;
  addListener(event: 'onBackGesture', listener: Listener): { remove(): void };
}

const moduleName = 'ZhihuPredictiveBack';
const nativeModule =
  Platform.OS === 'android' && Platform.Version >= 33
    ? requireOptionalNativeModule<PredictiveBackModule>(moduleName)
    : null;

// A module without releaseSurface uses the old JS-driven event protocol:
// it sends start/progress/cancel and never sends finish. Keep it on ordinary Back.
const previewModule =
  Platform.OS === 'android' &&
  Platform.Version >= 34 &&
  typeof nativeModule?.releaseSurface === 'function'
    ? nativeModule
    : null;
export const supportsPredictiveBack = previewModule !== null;

export const supportsSlideBack =
  typeof previewModule?.setSlideEnabled === 'function';

export function setPredictiveBackTarget(
  routeKey: string | null,
  slide = false,
): void {
  if (routeKey) previewModule?.setSlideEnabled?.(slide);
  previewModule?.setTarget(routeKey);
}

export function predictiveBackSurfaceId(routeKey: string): string {
  return `zhihu-back-surface-${routeKey}`;
}

export function predictiveBackDestinationId(sourceKey: string): string {
  return `zhihu-back-destination-${sourceKey}`;
}

/** Restore the still-mounted source if navigation declined a committed gesture. */
export function releasePredictiveBackSurface(gestureId: number): void {
  previewModule?.releaseSurface?.(gestureId);
}

export function setAndroidBackHandlerEnabled(
  enabled: boolean,
  allowHomePreview: boolean,
): void {
  nativeModule?.setBackHandlerEnabled(enabled, allowHomePreview);
}

export function addPredictiveBackListener(listener: Listener): {
  remove(): void;
} {
  return (
    previewModule?.addListener('onBackGesture', listener) ?? { remove() {} }
  );
}
