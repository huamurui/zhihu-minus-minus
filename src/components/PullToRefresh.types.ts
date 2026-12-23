import type { ReactElement } from 'react';

export interface PullToRefreshProps {
  children: ReactElement;
  enabled?: boolean;
  indicatorTop: number;
  /** Status bar height, when the content itself runs under it. Android only. */
  topInset?: number;
  onRefresh: () => void | Promise<void>;
  refreshing: boolean;
  backgroundColor: string;
  indicatorColor: string;
  indicatorTrackColor: string;
}
