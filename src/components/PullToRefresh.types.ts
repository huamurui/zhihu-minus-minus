import type { ReactElement } from 'react';
import type { SharedValue } from 'react-native-reanimated';

export interface PullToRefreshProps {
  children: ReactElement;
  enabled?: boolean;
  indicatorTop: number;
  /** Space left empty at rest between the header and `indicatorTop`. */
  gapAbove?: number;
  /** Space left empty at rest between `indicatorTop` and the first row. */
  gapBelow?: number;
  /** Status bar height, when the content itself runs under it. Android only. */
  topInset?: number;
  /** Fills the gap above the content, for headers that reach its top edge. Android only. */
  gapColor?: string;
  /** Receives how far the content is pushed down. Android only. */
  pullOffset?: SharedValue<number>;
  onRefresh: () => void | Promise<void>;
  refreshing: boolean;
  backgroundColor: string;
  indicatorColor: string;
  indicatorTrackColor: string;
}
