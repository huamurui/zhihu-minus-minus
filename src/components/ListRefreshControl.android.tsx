import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useThemeColor } from '@/components/Themed';
import type { ListRefreshControlProps } from './ListRefreshControl.types';
import { PullToRefresh } from './PullToRefresh';

/** How long the page may take to report that its refresh has started. */
const START_TIMEOUT_MS = 300;

/**
 * Pass as a list's `refreshControl` for the same ring as the home feed. The
 * scroll view renders itself inside it. It has to be React Native's own scroll
 * view: the one from gesture-handler takes over the touch after the first move,
 * and the list would stay half open.
 */
export function ListRefreshControl({
  refreshing,
  onRefresh,
  indicatorTop = 0,
  topInset,
  gapColor,
  pullOffset,
  children,
  style,
}: ListRefreshControlProps) {
  const color = useThemeColor({}, 'primary');
  const trackColor = useThemeColor({}, 'border');
  // Only a pull opens the list: a query refetching by itself must not move it.
  const [pull, setPull] = useState<'idle' | 'starting' | 'running'>('idle');

  useEffect(() => {
    if (pull === 'running' && !refreshing) setPull('idle');
    if (pull !== 'starting') return;
    if (refreshing) {
      setPull('running');
      return;
    }
    const timer = setTimeout(() => setPull('idle'), START_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [pull, refreshing]);

  if (!children) return null;
  return (
    <View style={style}>
      <PullToRefresh
        enabled={onRefresh !== undefined}
        refreshing={pull !== 'idle'}
        onRefresh={() => {
          setPull('starting');
          void onRefresh?.();
        }}
        indicatorTop={indicatorTop}
        topInset={topInset}
        gapColor={gapColor}
        pullOffset={pullOffset}
        backgroundColor="transparent"
        indicatorColor={color}
        indicatorTrackColor={trackColor}
      >
        {children}
      </PullToRefresh>
    </View>
  );
}
