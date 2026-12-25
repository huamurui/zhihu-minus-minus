import { StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/components/icons/Icon';
import { useThemeColor } from '@/components/Themed';
import { iconSize } from '@/constants/iconSize';

/** 「我的」和各设置页行首的图标：主题色浅底的圆，图标用链接色。 */
export function MenuIcon({ name }: { name: IconName }) {
  const backgroundColor = useThemeColor({}, 'primaryTransparent');
  const color = useThemeColor({}, 'link');
  return (
    <View style={[styles.circle, { backgroundColor }]}>
      <Icon name={name} size={iconSize.list} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    flexShrink: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
