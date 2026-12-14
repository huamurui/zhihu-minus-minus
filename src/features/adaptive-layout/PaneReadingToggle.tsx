import Ionicons from '@expo/vector-icons/Ionicons';
import { useContext } from 'react';
import { GlassNavigationButton } from '@/components/navigation/GlassNavigationButton';
import { PaneReadingContext } from './reading';

export function PaneReadingToggle({ color }: { color: string }) {
  const reading = useContext(PaneReadingContext);
  if (!reading) return null;
  return (
    <GlassNavigationButton
      accessibilityLabel={reading.expanded ? '显示列表' : '展开阅读'}
      onPress={reading.toggle}
      color={color}
      hitSlop={2}
      style={{ marginHorizontal: 4 }}
    >
      <Ionicons
        name={reading.expanded ? 'contract-outline' : 'expand-outline'}
        size={20}
        color={color}
      />
    </GlassNavigationButton>
  );
}
