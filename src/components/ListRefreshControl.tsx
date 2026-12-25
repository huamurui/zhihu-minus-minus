import { RefreshControl } from 'react-native';
import { useThemeColor } from '@/components/Themed';
import type { ListRefreshControlProps } from './ListRefreshControl.types';

/**
 * Pass as a list's `refreshControl`. iOS keeps the system spinner, which cannot
 * be switched off: a pull while the page is loading springs back at once.
 */
export function ListRefreshControl({
  refreshing,
  loading,
  onRefresh,
  indicatorTop,
}: ListRefreshControlProps) {
  const color = useThemeColor({}, 'primary');
  return (
    <RefreshControl
      enabled={onRefresh !== undefined}
      refreshing={refreshing && !loading}
      onRefresh={() => {
        if (!loading) void onRefresh?.();
      }}
      progressViewOffset={indicatorTop}
      tintColor={color}
    />
  );
}
