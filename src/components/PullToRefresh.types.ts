import type { ReactElement } from 'react';
import type { SharedValue } from 'react-native-reanimated';

export interface PullToRefreshProps {
  children: ReactElement;
  enabled?: boolean;
  indicatorTop: number;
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
