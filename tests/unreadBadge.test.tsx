import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { UnreadBadge } from '../src/components/UnreadBadge';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { contrastRatio } from '../src/utils/colorContrast';

let mockColorScheme: 'light' | 'dark' = 'light';

jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('../src/store/useSettingsStore', () => ({
  useSettingsStore: jest.requireActual('zustand').create(() => ({
    primaryColor: null,
    readingBackground: 'default',
    textContrast: 'standard',
    surfaceStyle: 'layered',
    fontSizeScale: 1,
    lineHeightScale: 1.5,
    unreadBadgeStyle: 'count',
  })),
}));
jest.mock('../src/components/useColorScheme', () => ({
  useColorScheme: () => mockColorScheme,
}));

test.each([
  ['count', 'corner'],
  ['tinted', 'corner'],
  ['count', 'inline'],
  ['tinted', 'inline'],
] as const)('%s style shows a capped number (%s)', async (style, placement) => {
  useSettingsStore.setState({ unreadBadgeStyle: style });
  await render(<UnreadBadge count={120} placement={placement} />);
  expect(screen.getByText('99+')).toBeTruthy();
  expect(screen.getByLabelText('99+ 条未读')).toBeTruthy();
});

test('the count is white on a red deep enough to read it', async () => {
  useSettingsStore.setState({ unreadBadgeStyle: 'count' });
  await render(<UnreadBadge count={3} placement="inline" />);
  const { color, backgroundColor } = StyleSheet.flatten(
    screen.getByText('3').props.style,
  );
  expect(color).toBe('#ffffff');
  expect(contrastRatio(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
});

test.each(['corner', 'inline'] as const)(
  'dot style keeps the unread signal without a number (%s)',
  async (placement) => {
    useSettingsStore.setState({ unreadBadgeStyle: 'dot' });
    await render(<UnreadBadge count={3} placement={placement} />);
    expect(screen.queryByText('3')).toBeNull();
    expect(screen.getByLabelText('3 条未读')).toBeTruthy();
  },
);

test.each([
  ['light', null],
  ['dark', null],
  ['light', '#eeee00'],
  ['dark', '#ec4899'],
] as const)(
  'numbers stay readable in %s mode with accent %s',
  async (scheme, primaryColor) => {
    mockColorScheme = scheme;
    for (const style of ['count', 'tinted'] as const) {
      useSettingsStore.setState({ unreadBadgeStyle: style, primaryColor });
      const host = await render(<UnreadBadge count={7} placement="inline" />);
      const { color, backgroundColor } = host.getByText('7').props.style;
      expect(contrastRatio(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
      if (style === 'count') expect(color).toBe('#ffffff');
      await host.unmount();
    }
    mockColorScheme = 'light';
    useSettingsStore.setState({ primaryColor: null });
  },
);

test('hidden style and zero counts render nothing', async () => {
  useSettingsStore.setState({ unreadBadgeStyle: 'hidden' });
  const hidden = await render(<UnreadBadge count={5} placement="corner" />);
  expect(hidden.toJSON()).toBeNull();
  useSettingsStore.setState({ unreadBadgeStyle: 'count' });
  const empty = await render(<UnreadBadge count={0} placement="inline" />);
  expect(empty.toJSON()).toBeNull();
});
