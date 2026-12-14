import { requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

/** Where UIKit places a top bar: its distance from the view's top, left and right edges. */
export interface TopBarRegion {
  top: number;
  left: number;
  right: number;
}

interface TopBarRegionNativeViewProps extends ViewProps {
  onRegionChange?: (event: { nativeEvent: TopBarRegion }) => void;
}

export const TopBarRegionNativeView =
  requireNativeView<TopBarRegionNativeViewProps>('LayoutRegion');
