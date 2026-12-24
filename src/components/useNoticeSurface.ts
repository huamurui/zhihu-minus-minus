import { StyleSheet } from 'react-native';
import { useRuntimeThemeColors } from './Themed';

/** 浮在底部操作栏上方的提示共用的外观，和操作栏一致。 */
export function useNoticeSurface() {
  const colors = useRuntimeThemeColors();
  return {
    surface: {
      backgroundColor: colors.surface,
      borderColor: colors.contentBorderStrong,
      borderWidth: StyleSheet.hairlineWidth,
    },
    textColor: colors.text,
    actionColor: colors.link,
  };
}
