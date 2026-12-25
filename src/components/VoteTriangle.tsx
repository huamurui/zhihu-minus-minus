import type { ColorValue } from 'react-native';
import { Icon } from '@/components/icons/Icon';
import { iconSize } from '@/constants/iconSize';

/** 赞同和反对用的三角：没投是空心，投了是实心。 */
export function VoteTriangle({
  active,
  color,
  direction,
  size = iconSize.compact,
}: {
  active: boolean;
  color: ColorValue;
  direction: 'up' | 'down';
  size?: number;
}) {
  const shape = direction === 'up' ? 'triangle' : 'triangle-inverted';
  return (
    <Icon name={active ? `${shape}-filled` : shape} size={size} color={color} />
  );
}
