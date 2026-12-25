import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { Pressable, type PressableProps } from 'react-native-gesture-handler';

/**
 * 播放页上的按钮。画面本身也认点击、双击和长按，React Native 自带的按钮
 * 拦不住它，点一下按钮会顺带把控制条收起；手势库的按钮才会只触发自己。
 */
export function PlayerButton({
  style,
  ...props
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => [styles.button, style, pressed && styles.pressed]}
    />
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
