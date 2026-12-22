import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, useEffect } from 'react';
import { View as RNView, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { BouncyButton } from '@/components/BouncyButton';
import { Text, useThemeColor } from '@/components/Themed';
import { useSettingsStore } from '@/store/useSettingsStore';
import { type ThemeMode, useThemeStore } from '@/store/useThemeStore';
import { selectionAsync } from '@/utils/haptics';

const THEME_MODE_OPTIONS: ReadonlyArray<{
  mode: ThemeMode;
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
}> = [
  { mode: 'system', label: '系统', icon: 'phone-portrait-outline' },
  { mode: 'light', label: '浅色', icon: 'sunny-outline' },
  { mode: 'dark', label: '深色', icon: 'moon-outline' },
];

export function ThemeModeSelector() {
  const themeMode = useThemeStore((state) => state.themeMode);
  const setThemeMode = useThemeStore((state) => state.setThemeMode);
  const { fontScale } = useWindowDimensions();
  const textScale =
    Math.max(1, fontScale) * useSettingsStore((state) => state.fontSizeScale);
  const primaryColor = useThemeColor({}, 'primary');
  const controlBackground = useThemeColor({}, 'controlBackground');
  const mutedTextColor = useThemeColor({}, 'textSecondary');
  const indicatorBackground = useThemeColor({}, 'primary_26');
  const controlBorder = useThemeColor({}, 'controlBorder');
  const selectedIndex = THEME_MODE_OPTIONS.findIndex(
    ({ mode }) => mode === themeMode,
  );
  const position = useSharedValue(selectedIndex);
  const controlWidth = useSharedValue(0);

  useEffect(() => {
    position.value = withTiming(selectedIndex, { duration: 200 });
  }, [position, selectedIndex]);

  const indicatorStyle = useAnimatedStyle(() => {
    // The track's 3px padding on each side is outside the options.
    const optionWidth =
      Math.max(0, controlWidth.value - 6) / THEME_MODE_OPTIONS.length;
    return {
      width: Math.max(0, optionWidth),
      opacity: controlWidth.value > 0 ? 1 : 0,
      transform: [{ translateX: position.value * optionWidth }],
    };
  });

  const handleSelect = (mode: ThemeMode) => {
    if (mode === themeMode) return;
    void selectionAsync();
    setThemeMode(mode);
  };

  return (
    <RNView style={styles.container} testID="theme-mode-selector">
      <RNView style={styles.headingCopy}>
        <RNView
          style={[styles.iconWrapper, { backgroundColor: controlBackground }]}
        >
          <Ionicons name="contrast-outline" size={18} color={primaryColor} />
        </RNView>
        <Text numberOfLines={1} style={styles.title}>
          主题模式
        </Text>
      </RNView>

      <RNView
        style={[
          styles.segmentedControl,
          { backgroundColor: controlBackground, borderColor: controlBorder },
          { minWidth: 168 * textScale, maxWidth: 228 * textScale },
        ]}
        accessibilityRole="radiogroup"
        accessibilityLabel="主题模式"
        onLayout={({ nativeEvent }) => {
          controlWidth.value = nativeEvent.layout.width;
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            { backgroundColor: indicatorBackground },
            indicatorStyle,
          ]}
        />
        {THEME_MODE_OPTIONS.map(({ mode, label, icon }, index) => {
          const isSelected = mode === themeMode;
          return (
            <BouncyButton
              key={mode}
              testID={`theme-mode-${mode}`}
              accessibilityRole="radio"
              accessibilityLabel={mode === 'system' ? '跟随系统' : label}
              accessibilityState={{ checked: isSelected }}
              onPress={() => handleSelect(mode)}
              style={styles.option}
            >
              <OptionFace
                icon={icon}
                label={label}
                color={mutedTextColor}
                index={index}
                position={position}
              />
              <OptionFace
                selected
                icon={icon}
                label={label}
                color={primaryColor}
                index={index}
                position={position}
              />
            </BouncyButton>
          );
        })}
      </RNView>
    </RNView>
  );
}

/**
 * 选中和未选中的样子叠在一起，按底色滑到的位置交叉淡化。图标是字体，
 * 不能直接渐变颜色；两份文字的粗细也不一样。
 */
function OptionFace({
  icon,
  label,
  color,
  index,
  position,
  selected = false,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  color: string;
  index: number;
  position: SharedValue<number>;
  selected?: boolean;
}) {
  const fade = useAnimatedStyle(() => {
    const near = 1 - Math.min(1, Math.abs(position.value - index));
    return { opacity: selected ? near : 1 - near };
  });
  return (
    <Animated.View
      // 按钮自己有朗读文字，叠着的两份都不用念。
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.face, selected && styles.faceOnTop, fade]}
    >
      <Ionicons name={icon} size={14} color={color} />
      <Text
        numberOfLines={1}
        style={[
          styles.optionLabel,
          { color },
          selected && styles.selectedOptionLabel,
        ]}
      >
        {label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // 屏幕窄或字体大时，选项换到下一行，不截断文字。
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headingCopy: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrapper: {
    flexShrink: 0,
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '500',
  },
  segmentedControl: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    padding: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  indicator: {
    position: 'absolute',
    left: 3,
    top: 3,
    bottom: 3,
    borderRadius: 999,
  },
  option: {
    flex: 1,
    minHeight: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  faceOnTop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  optionLabel: {
    flexShrink: 1,
    fontSize: 13,
  },
  selectedOptionLabel: {
    fontWeight: '700',
  },
});
