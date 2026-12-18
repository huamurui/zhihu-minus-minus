import {
  DEFAULT_RIPPLE_RADIUS,
  getRippleButtonStyles,
} from '../src/components/bouncyButtonStyles';

const radiusOf = (style: Parameters<typeof getRippleButtonStyles>[0]) =>
  getRippleButtonStyles(style).container.borderRadius;

test('keeps an explicit radius', () => {
  expect(radiusOf({ borderRadius: 99 })).toBe(99);
  expect(radiusOf({ borderRadius: 0, padding: 12 })).toBe(0);
});

test('rounds the ripple when padding keeps content clear of the corners', () => {
  expect(radiusOf({ paddingHorizontal: 8 })).toBe(DEFAULT_RIPPLE_RADIUS);
  expect(radiusOf({ padding: 16 })).toBe(DEFAULT_RIPPLE_RADIUS);
  expect(radiusOf({ paddingVertical: 10 })).toBe(DEFAULT_RIPPLE_RADIUS);
  expect(radiusOf({ paddingLeft: 8, paddingRight: 12 })).toBe(
    DEFAULT_RIPPLE_RADIUS,
  );
});

test('keeps rounded corners on fully outlined buttons', () => {
  expect(radiusOf({ borderWidth: 1, paddingHorizontal: 12 })).toBe(
    DEFAULT_RIPPLE_RADIUS,
  );
});

test('rounds fixed-size icon buttons', () => {
  expect(radiusOf({ width: 36, height: 36 })).toBe(DEFAULT_RIPPLE_RADIUS);
});

test('uses square corners when content would touch a rounded corner', () => {
  // 文字链接、标题行：没有内边距，文字贴在角上。
  expect(radiusOf({})).toBe(0);
  // 只有上下 4dp 的排序 tab。
  expect(radiusOf({ paddingVertical: 4 })).toBe(0);
  // 只有一侧留够。
  expect(radiusOf({ paddingLeft: 12 })).toBe(0);
  // tab 下划线、全宽行的分隔线：即使留了内边距，两端也不能弯。
  expect(radiusOf({ borderBottomWidth: 2, paddingVertical: 12 })).toBe(0);
  expect(radiusOf({ borderTopWidth: 1, padding: 16 })).toBe(0);
  // 百分比等非数值内边距不算留够。
  expect(radiusOf({ paddingHorizontal: '5%' })).toBe(0);
});

test('still clips the ripple and moves padding to the content', () => {
  const { container, content } = getRippleButtonStyles({
    paddingHorizontal: 8,
    margin: 4,
  });
  expect(container.overflow).toBe('hidden');
  expect(container.margin).toBe(4);
  expect(container.paddingHorizontal).toBeUndefined();
  expect(content.paddingHorizontal).toBe(8);
});
