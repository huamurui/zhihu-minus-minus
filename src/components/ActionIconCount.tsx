import type { ReactNode } from 'react';
import { type ColorValue, StyleSheet, Text, View } from 'react-native';
import { useContentActionBarColor } from '@/components/ContentActionBarColor';
import { useThemeColor } from '@/components/Themed';
import { formatCount } from '@/utils/formatCount';

const countLineHeight = 14;
const countMaxFontSizeMultiplier = 1.2;
// 为系统字体放大后的计数预留一行空间。
export const actionIconCountReservedHeight = Math.ceil(
  countLineHeight * countMaxFontSizeMultiplier,
);

export function hasActionIconCount(count?: number): count is number {
  return count !== undefined && Number.isFinite(count) && count >= 0;
}

/** Overlay the count outside the button's circular ripple mask. */
export function ActionIconCount({
  children,
  count,
  color,
}: {
  children: ReactNode;
  count?: number;
  color?: ColorValue;
}) {
  const secondaryColor = useThemeColor({}, 'textSecondary');
  const actionColor = useContentActionBarColor(secondaryColor);

  return (
    <View pointerEvents="box-none" accessible={false}>
      {children}
      {hasActionIconCount(count) ? (
        <View pointerEvents="none" style={styles.overlay}>
          <Text
            accessible={false}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            maxFontSizeMultiplier={countMaxFontSizeMultiplier}
            style={[styles.count, { color: color ?? actionColor }]}
          >
            {formatCount(count)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
  },
  count: {
    fontSize: 10,
    lineHeight: countLineHeight,
    fontWeight: '600',
    textAlign: 'center',
    includeFontPadding: false,
  },
});
