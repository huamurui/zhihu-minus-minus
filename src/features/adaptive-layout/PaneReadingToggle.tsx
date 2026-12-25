import { useContext } from 'react';
import { Icon } from '@/components/icons/Icon';
import { GlassNavigationButton } from '@/components/navigation/GlassNavigationButton';
import { iconSize } from '@/constants/iconSize';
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
      <Icon
        name={reading.expanded ? 'arrows-minimize' : 'arrows-maximize'}
        size={iconSize.bar}
        color={color}
      />
    </GlassNavigationButton>
  );
}
