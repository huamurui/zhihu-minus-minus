import { View } from 'react-native';
import { BouncyButton } from '@/components/BouncyButton';
import { Text } from '@/components/Themed';

/**
 * 并排列出全部排序方式，当前的加粗，点哪个用哪个。
 * 只写当前一种时像普通文字，看不出可以切换。
 */
export function SortOptions<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <BouncyButton
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            hitSlop={{ top: 8, bottom: 8 }}
            style={{ paddingHorizontal: 8, paddingVertical: 4 }}
          >
            <Text
              type={selected ? 'default' : 'secondary'}
              style={{ fontSize: 14, fontWeight: selected ? '600' : '400' }}
            >
              {option.label}
            </Text>
          </BouncyButton>
        );
      })}
    </View>
  );
}
