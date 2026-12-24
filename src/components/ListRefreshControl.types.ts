import type { ReactElement } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

export interface ListRefreshControlProps {
  refreshing: boolean;
  /**
   * The page shows a loading ring of its own. The list then cannot be pulled,
   * so there is never a second one.
   */
  loading: boolean;
  /** Without it the list cannot be pulled. */
  onRefresh?: () => unknown;
  /** Top edge of the content at rest, when the list runs under a header. */
  indicatorTop?: number;
  /** Space left empty at rest between the header and `indicatorTop`. Android only. */
  gapAbove?: number;
  /** Space left empty at rest between `indicatorTop` and the first row. Android only. */
  gapBelow?: number;
  /** Status bar height, when the content itself runs under it. */
  topInset?: number;
  /** Fills the gap above the list, for headers that reach its top edge. Android only. */
  gapColor?: string;
  /** Receives how far the list is pushed down. Android only. */
  pullOffset?: SharedValue<number>;
  /** Both are filled in by the scroll view on Android. */
  children?: ReactElement;
  style?: StyleProp<ViewStyle>;
}
