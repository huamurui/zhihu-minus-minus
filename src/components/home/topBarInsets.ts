import type { EdgeInsets } from 'react-native-safe-area-context';
import type { TopBarRegion } from '@/modules/layout-region';
import { TOP_NAV_SIDE_MARGIN } from './ScrollableNavigationRow';

/**
 * Insets for the home navigation row once iOS has reported where a top bar goes.
 *
 * The row starts at the region's top. Only when that is above the safe area does
 * the bar share a row with the status items (iPhone Duo's inner display), and
 * only then are the region's sides applied; elsewhere the sides stay as they are.
 */
export function getTopBarInsets(
  safeAreaInsets: EdgeInsets,
  region: TopBarRegion | null,
): EdgeInsets {
  if (!region) return safeAreaInsets;
  if (region.top >= safeAreaInsets.top) {
    return { ...safeAreaInsets, top: region.top };
  }
  return {
    ...safeAreaInsets,
    top: region.top,
    left: Math.max(safeAreaInsets.left, region.left - TOP_NAV_SIDE_MARGIN),
    right: Math.max(safeAreaInsets.right, region.right - TOP_NAV_SIDE_MARGIN),
  };
}
