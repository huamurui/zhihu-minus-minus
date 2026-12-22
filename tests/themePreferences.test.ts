import { selectThemePreferences } from '../src/constants/theme';

const state = {
  primaryColor: '#0084ff',
  readingBackground: 'default',
  textContrast: 'standard',
  surfaceStyle: 'layered',
} as const;

test('theme preferences keep their identity until a theme setting changes', () => {
  const first = selectThemePreferences({ ...state });
  // 改动别的设置会产生新的 state，但取色的组件不应因此重渲染
  expect(selectThemePreferences({ ...state })).toBe(first);
  const next = selectThemePreferences({ ...state, primaryColor: '#ff0000' });
  expect(next).not.toBe(first);
  expect(next.primaryColor).toBe('#ff0000');
});
