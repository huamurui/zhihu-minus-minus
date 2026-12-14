import { requireOptionalNativeModule } from 'expo';
import { StyleSheet } from 'react-native';
import { TopBarRegionNativeView } from '@/modules/layout-region';
import type { TopBarRegionProbeProps } from './TopBarRegionProbe';

// Builds made before this module was added keep using safe-area insets.
const available = requireOptionalNativeModule('LayoutRegion') != null;

/**
 * Fills its parent and reports where UIKit would place a top bar there. Nothing
 * is reported before iOS 27.2, which introduced the query.
 */
export function TopBarRegionProbe({ onChange }: TopBarRegionProbeProps) {
  if (!available) return null;
  return (
    <TopBarRegionNativeView
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onRegionChange={(event) => {
        const { top, left, right } = event.nativeEvent;
        onChange({ top, left, right });
      }}
    />
  );
}
