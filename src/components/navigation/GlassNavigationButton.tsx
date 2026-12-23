import type { GlassEffectStyleConfig, GlassStyle } from 'expo-glass-effect';
import type React from 'react';
import {
  type Insets,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  type ViewStyle,
} from 'react-native';
import { BouncyButton } from '@/components/BouncyButton';
import { Icon } from '@/components/icons/Icon';
import {
  FloatingSurface,
  useIsLiquidGlassActive,
} from '@/components/surfaces/FloatingSurface';
import { useThemeColor } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import { iconSize } from '@/constants/iconSize';

export type GlassNavigationIconType =
  | 'back'
  | 'close'
  | 'search'
  | 'download'
  | 'more';

export interface GlassNavigationButtonProps {
  icon?: GlassNavigationIconType;
  accessibilityLabel: string;
  accessibilityRole?: 'button';
  onPress: () => void;
  disabled?: boolean;
  size?: number;
  color?: string;
  backgroundColor?: string;
  glassStyle?: GlassStyle | GlassEffectStyleConfig;
  colorScheme?: 'light' | 'dark' | 'auto';
  hitSlop?: Insets | number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children?: React.ReactNode;
}

function renderIcon(icon: GlassNavigationIconType | undefined, color: string) {
  switch (icon) {
    case 'back':
      return (
        <Icon
          name={Platform.OS === 'ios' ? 'chevron-left' : 'arrow-left'}
          size={iconSize.bar}
          color={color}
          style={Platform.OS === 'ios' ? styles.iosBackShift : undefined}
        />
      );
    case 'close':
      return <Icon name="x" size={iconSize.bar} color={color} />;
    case 'search':
      return <Icon name="search" size={iconSize.bar} color={color} />;
    case 'download':
      return <Icon name="download" size={iconSize.bar} color={color} />;
    case 'more':
      return <Icon name="dots" size={iconSize.bar} color={color} />;
    default:
      return null;
  }
}

/**
 * 统一导航按钮（返回、关闭、搜索等）：
 * - iOS 26+ 原生 Liquid Glass 模式：采用系统原生 GlassView 圆形按钮，开启 isInteractive
 *   由系统底层提供光学触觉交互，避免父级 opacity/scale 动画撕裂材质；
 * - 其他模式使用 BouncyButton，默认透明，可通过 backgroundColor 指定底色。
 */
export function GlassNavigationButton({
  icon = 'back',
  accessibilityLabel,
  accessibilityRole = 'button',
  onPress,
  disabled = false,
  size = 40,
  color,
  backgroundColor,
  glassStyle = 'regular',
  colorScheme: preferredColorScheme = 'auto',
  hitSlop = 8,
  style,
  testID,
  children,
}: GlassNavigationButtonProps) {
  const currentTheme = useColorScheme();
  const themeIconColor = useThemeColor({}, 'textSecondary');
  const isGlassActive = useIsLiquidGlassActive();

  const resolvedColorScheme: 'light' | 'dark' =
    preferredColorScheme === 'auto'
      ? currentTheme === 'dark'
        ? 'dark'
        : 'light'
      : preferredColorScheme;

  // 顶部图标用深灰，不和标题抢；指定了明暗的按钮压在图片上，不跟主题走。
  const defaultIconColor =
    preferredColorScheme === 'auto'
      ? themeIconColor
      : resolvedColorScheme === 'dark'
        ? '#FFFFFF'
        : '#111111';

  const iconColor = color ?? defaultIconColor;
  const borderRadius = size / 2;

  const content = children ?? renderIcon(icon, iconColor);

  if (isGlassActive) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        disabled={disabled}
        hitSlop={hitSlop}
        style={[
          styles.container,
          {
            width: size,
            height: size,
            borderRadius,
          },
          style,
        ]}
      >
        <FloatingSurface
          glassStyle={glassStyle}
          colorScheme={resolvedColorScheme}
          isInteractive={!disabled}
          style={[
            styles.surface,
            {
              width: size,
              height: size,
              borderRadius,
            },
          ]}
        >
          {content}
        </FloatingSurface>
      </Pressable>
    );
  }

  return (
    <BouncyButton
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={disabled}
      hitSlop={hitSlop}
      style={[
        styles.fallbackButton,
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: backgroundColor ?? 'transparent',
        },
        style,
      ]}
    >
      {content}
    </BouncyButton>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  surface: {
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  fallbackButton: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  iosBackShift: {
    marginLeft: -1,
  },
});
