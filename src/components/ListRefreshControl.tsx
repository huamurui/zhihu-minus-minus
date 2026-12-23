import { RefreshControl } from 'react-native';
import { useThemeColor } from '@/components/Themed';
import type { ListRefreshControlProps } from './ListRefreshControl.types';

/** Pass as a list's `refreshControl`. iOS keeps the system spinner. */
export function ListRefreshControl({
  refreshing,
  onRefresh,
  indicatorTop,
}: ListRefreshControlProps) {
  const color = useThemeColor({}, 'primary');
  return (
    <RefreshControl
      enabled={onRefresh !== undefined}
      refreshing={refreshing}
      onRefresh={() => void onRefresh?.()}
      progressViewOffset={indicatorTop}
      tintColor={color}
    />
  );
}
