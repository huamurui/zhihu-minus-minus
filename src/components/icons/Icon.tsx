import * as Font from 'expo-font';
import { memo, useEffect, useState } from 'react';
import {
  type ColorValue,
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
} from 'react-native';
import { glyphMap } from './glyphMap';

const FAMILY = 'TablerIcons';
const iconFont: number = require('@/assets/fonts/TablerIcons.ttf');

/** Tabler Icons 的名称。实心版是单独的名称，以 `-filled` 结尾。 */
export type IconName = keyof typeof glyphMap;

/** 启动时提前加载，首屏图标不用等。重复调用不会重新加载。 */
export function loadIconFont(): Promise<void> {
  return Font.loadAsync({ [FAMILY]: iconFont });
}

export interface IconProps {
  name: IconName;
  size: number;
  color: ColorValue;
  style?: StyleProp<TextStyle>;
  /** 图标单独表达意思时才写；按钮的说明写在按钮上。 */
  accessibilityLabel?: string;
  testID?: string;
}

/**
 * 全 App 的图标。图标是字体里的一个字，比 SVG 便宜，列表里可以放心用。
 * 大小用 constants/iconSize.ts 里的几档，颜色规则见 docs/DESIGN_TOKENS.md。
 */
export const Icon = memo(function Icon({
  name,
  size,
  color,
  style,
  accessibilityLabel,
  testID,
}: IconProps) {
  const [ready, setReady] = useState(() => Font.isLoaded(FAMILY));

  useEffect(() => {
    if (ready) return;
    let mounted = true;
    loadIconFont().then(
      () => mounted && setReady(true),
      // 字体随包带着，读不出来时留空，不影响按钮本身。
      () => undefined,
    );
    return () => {
      mounted = false;
    };
  }, [ready]);

  return (
    <Text
      testID={testID}
      // 没有说明的图标要整个藏起来：按钮没写说明时，系统会把里面的文字拼成说明。
      accessible={accessibilityLabel ? undefined : false}
      accessibilityElementsHidden={!accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'auto' : 'no'}
      accessibilityLabel={accessibilityLabel}
      allowFontScaling={false}
      selectable={false}
      style={[
        styles.glyph,
        { width: size, height: size, fontSize: size, lineHeight: size, color },
        style,
      ]}
    >
      {/* 没加载好时先占住位置，不露出缺字的方框。 */}
      {ready ? String.fromCodePoint(glyphMap[name]) : ''}
    </Text>
  );
});

const styles = StyleSheet.create({
  glyph: {
    fontFamily: FAMILY,
    fontWeight: 'normal',
    fontStyle: 'normal',
    textAlign: 'center',
    includeFontPadding: false,
  },
});
