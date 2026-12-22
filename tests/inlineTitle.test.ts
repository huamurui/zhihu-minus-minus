import { fitsTwoLines } from '../src/utils/inlineTitle';

// A 360 wide phone leaves 248 between the back and more buttons.
test.each([
  ['短标题', '如何正确使用知乎？', true],
  ['27 个字', '字'.repeat(27), true],
  ['29 个字', '字'.repeat(29), false],
  ['英文按窄字算', 'How to use Zhihu the right way in 2026?', true],
  ['很长的英文', 'word '.repeat(12), false],
])('%s', (_name, title, expected) => {
  expect(fitsTwoLines(title, 248, 17)).toBe(expected);
});

test('larger text leaves room for fewer characters', () => {
  const title = '字'.repeat(24);
  expect(fitsTwoLines(title, 248, 17)).toBe(true);
  expect(fitsTwoLines(title, 248, 17 * 1.3)).toBe(false);
});
