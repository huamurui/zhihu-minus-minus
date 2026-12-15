import { useWindowDimensions } from 'react-native';
import { useSettingsStore } from '@/store/useSettingsStore';

export const DETAIL_NAVIGATION_HEIGHT = 56;

/** Keep the reserved content inset in sync with reading and system text scaling. */
export function useDetailNavigationHeight(): number {
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const lineHeightScale = useSettingsStore((state) => state.lineHeightScale);
  const { fontScale } = useWindowDimensions();
  return Math.max(
    DETAIL_NAVIGATION_HEIGHT,
    Math.ceil(
      40 *
        Math.max(1, fontSizeScale) *
        Math.max(1, lineHeightScale / 1.5) *
        Math.max(1, fontScale) +
        12,
    ),
  );
}
