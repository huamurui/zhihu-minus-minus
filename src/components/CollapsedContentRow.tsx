import Ionicons from '@expo/vector-icons/Ionicons';
import { BouncyButton } from '@/components/BouncyButton';
import { Text, useThemeColor } from '@/components/Themed';
import type { CollapsedGroup } from '@/utils/feedFilter';

export function CollapsedContentRow({
  group,
  expandedKeys,
  toggleCollapsed,
  showReason,
}: {
  group: CollapsedGroup<unknown>;
  expandedKeys: ReadonlySet<string>;
  toggleCollapsed: (groupKey: string) => void;
  showReason: boolean;
}) {
  const tintColor = useThemeColor({}, 'primary');
  const expanded = expandedKeys.has(group.groupKey);

  return (
    <BouncyButton
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      onPress={() => toggleCollapsed(group.groupKey)}
      className="mx-2 my-1 flex-row items-center justify-between rounded-xl px-4 py-3"
      style={{ backgroundColor: `${tintColor}14` }}
    >
      <Text type="secondary">
        {expanded
          ? `已展开 ${group.items.length} 条`
          : `已折叠 ${group.items.length} 条`}
        {showReason && !expanded && group.reasons.length > 0
          ? ` · ${group.reasons.join('、')}`
          : ''}
      </Text>
      <Ionicons
        name={expanded ? 'chevron-up' : 'chevron-down'}
        size={16}
        color={tintColor}
      />
    </BouncyButton>
  );
}
