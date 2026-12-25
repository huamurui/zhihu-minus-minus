import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const nativeModule =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<{ setDark(dark: boolean): Promise<void> }>(
        'ZhihuNavigationBar',
      )
    : null;

/** Keeps Android's button navigation bar in step with the app's theme. */
export function useNavigationBarTheme(dark: boolean): void {
  useEffect(() => {
    void nativeModule?.setDark(dark).catch(() => undefined);
  }, [dark]);
}
