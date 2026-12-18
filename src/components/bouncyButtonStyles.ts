import type { ViewStyle } from 'react-native';

const CONTENT_STYLE_KEYS = [
  'alignContent',
  'alignItems',
  'columnGap',
  'flexDirection',
  'flexWrap',
  'gap',
  'justifyContent',
  'padding',
  'paddingBottom',
  'paddingEnd',
  'paddingHorizontal',
  'paddingLeft',
  'paddingRight',
  'paddingStart',
  'paddingTop',
  'paddingVertical',
  'rowGap',
] as const satisfies readonly (keyof ViewStyle)[];

/** 未指定圆角时水波纹裁剪层的默认圆角。 */
export const DEFAULT_RIPPLE_RADIUS = 8;

const numeric = (...values: unknown[]) => {
  const value = values.find((item) => item !== undefined);
  return typeof value === 'number' ? value : 0;
};

/**
 * 内容离四个圆角都至少有一个圆角半径的距离时，默认圆角才不会裁到内容：
 * 左右两侧都留够内边距，或上下两侧都留够，或宽高固定（居中的图标按钮）。
 * 文字链接这类不留内边距的按钮改用直角，避免文字被裁掉。
 */
function getDefaultRippleRadius(style: ViewStyle) {
  // 只画一边的边框（tab 下划线、分隔线）圆角后两端会弯，一律直角。
  const hasSingleSideBorder = [
    style.borderTopWidth,
    style.borderBottomWidth,
    style.borderLeftWidth,
    style.borderRightWidth,
    style.borderStartWidth,
    style.borderEndWidth,
  ].some((width) => typeof width === 'number' && width > 0);
  if (hasSingleSideBorder) return 0;
  const left = numeric(
    style.paddingLeft,
    style.paddingStart,
    style.paddingHorizontal,
    style.padding,
  );
  const right = numeric(
    style.paddingRight,
    style.paddingEnd,
    style.paddingHorizontal,
    style.padding,
  );
  const top = numeric(style.paddingTop, style.paddingVertical, style.padding);
  const bottom = numeric(
    style.paddingBottom,
    style.paddingVertical,
    style.padding,
  );
  const hasHorizontalRoom = Math.min(left, right) >= DEFAULT_RIPPLE_RADIUS;
  const hasVerticalRoom = Math.min(top, bottom) >= DEFAULT_RIPPLE_RADIUS;
  const hasFixedSize =
    typeof style.width === 'number' && typeof style.height === 'number';
  return hasHorizontalRoom || hasVerticalRoom || hasFixedSize
    ? DEFAULT_RIPPLE_RADIUS
    : 0;
}

export function getRippleButtonStyles(style: ViewStyle) {
  const container: ViewStyle = {
    ...style,
    borderRadius: style.borderRadius ?? getDefaultRippleRadius(style),
    overflow: 'hidden',
  };
  const content: ViewStyle = {
    alignSelf: 'stretch',
    // 只有调用方明确设置高度时才填满，普通图标按钮按内容高度显示。
    flexGrow: style.height != null && style.height !== 'auto' ? 1 : 0,
    flexShrink: 1,
    minHeight: style.minHeight,
  };

  // 外层保留尺寸、外边距和圆角；内层负责内容布局，避免新增裁剪层改变按钮排版。
  const moveContentStyle = <K extends keyof ViewStyle>(key: K) => {
    if (style[key] !== undefined) {
      content[key] = style[key];
      delete container[key];
    }
  };
  for (const key of CONTENT_STYLE_KEYS) moveContentStyle(key);

  return { container, content };
}
