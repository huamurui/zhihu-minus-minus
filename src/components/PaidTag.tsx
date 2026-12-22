import { Text, useThemeColor } from '@/components/Themed';

/** 放在标题文字最前面，和标题一起换行、省略。 */
export function PaidTag() {
  const color = useThemeColor({}, 'warning');
  return <Text style={{ color, fontSize: 13, fontWeight: '600' }}>付费 </Text>;
}
