import type { NativeStackNavigationOptions } from 'expo-router/native-stack';
import { Platform } from 'react-native';
import { useThemeColor } from '@/components/Themed';

/** 设置类页面的顶栏：Android 上和页面同色，不在卡片上方压一条白边。 */
export function useSettingsScreenOptions(
  title: string,
): NativeStackNavigationOptions {
  const backgroundColor = useThemeColor({}, 'background');
  return {
    title,
    headerShadowVisible: false,
    ...(Platform.OS === 'android' && { headerStyle: { backgroundColor } }),
  };
}
