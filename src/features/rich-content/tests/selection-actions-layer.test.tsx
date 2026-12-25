import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { ContentActionBar } from '@/components/ContentActionBar';
import { SelectionActions } from '../components/SelectionActions';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 12, left: 0, right: 0 }),
}));
jest.mock('@/components/Themed', () => ({
  Text: jest.requireActual('react-native').Text,
  useRuntimeThemeColors: () => ({}),
}));
jest.mock('@/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('@/components/surfaces/FloatingSurface', () => ({
  FloatingSurface: jest.requireActual('react-native').View,
  useIsLiquidGlassActive: () => false,
}));
jest.mock('expo-glass-effect', () => ({
  GlassContainer: jest.requireActual('react-native').View,
}));

const layerOf = async (element: ReactElement) => {
  const host = await render(element);
  const root = host.toJSON();
  if (!root || Array.isArray(root)) throw new Error('需要唯一的根节点');
  return StyleSheet.flatten(root.props.style).zIndex ?? 0;
};

test('选字时的操作条盖在底部操作栏上面，不会被挡住点不到', async () => {
  const bar = await layerOf(
    <ContentActionBar bottomInset={12} variant="islands" />,
  );
  const selection = await layerOf(
    <SelectionActions
      text="正文"
      pending={false}
      onCancel={jest.fn()}
      onLike={jest.fn()}
    />,
  );
  expect(selection).toBeGreaterThan(bar);
});
