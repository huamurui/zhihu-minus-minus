import type { ReactElement } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

export interface ListRefreshControlProps {
  refreshing: boolean;
  /** Without it the list cannot be pulled. */
  onRefresh?: () => unknown;
  /** Top edge of the content at rest, when the list runs under a header. */
  indicatorTop?: number;
  /** Status bar height, when the content itself runs under it. */
  topInset?: number;
  /** Both are filled in by the scroll view on Android. */
  children?: ReactElement;
  style?: StyleProp<ViewStyle>;
}
