import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export interface PredictiveBackEvent {
  phase: 'commit' | 'finish';
  routeKey: string;
  gestureId: number;
}

type Listener = (event: PredictiveBackEvent) => void;

export interface BackGestureInsets {
  left: number;
  right: number;
}

interface PredictiveBackModule {
  getBackGestureInsets?(): Promise<BackGestureInsets>;
  setTarget(routeKey: string | null): void;
  setBackHandlerEnabled(enabled: boolean, allowHomePreview: boolean): void;
  releaseSurface?(gestureId: number): void;
  addListener(event: 'onBackGesture', listener: Listener): { remove(): void };
}

const moduleName = 'ZhihuPredictiveBack';
const installedModule =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<PredictiveBackModule>(moduleName)
    : null;
const nativeModule =
  Platform.OS === 'android' && Platform.Version >= 33 ? installedModule : null;

// A module without releaseSurface uses the old JS-driven event protocol:
// it sends start/progress/cancel and never sends finish. Keep it on ordinary Back.
const previewModule =
  Platform.OS === 'android' &&
  Platform.Version >= 34 &&
  typeof nativeModule?.releaseSurface === 'function'
    ? nativeModule
    : null;
export const supportsPredictiveBack = previewModule !== null;

export function setPredictiveBackTarget(routeKey: string | null): void {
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

/**
 * Width in dp of the strips at both sides of the screen where Android's own
 * Back gesture starts. Zero with button navigation, or without the module.
 */
export async function getBackGestureInsets(): Promise<BackGestureInsets> {
  return (
    (await installedModule?.getBackGestureInsets?.()) ?? { left: 0, right: 0 }
  );
}
