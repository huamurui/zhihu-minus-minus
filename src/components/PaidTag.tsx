import { Text } from 'react-native';
import { useThemeColor } from '@/components/Themed';
import { useSettingsStore } from '@/store/useSettingsStore';

/**
 * 放在标题或摘要文字最前面，和文字一起换行、省略。
 * 不用 Themed 的 Text：它自带行高，嵌在段落里会把整段的行距压小。
 */
export function PaidTag() {
  const color = useThemeColor({}, 'warning');
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  return (
    <Text style={{ color, fontSize: 13 * fontSizeScale, fontWeight: '600' }}>
      付费{' '}
    </Text>
  );
}
