import { fireEvent, render } from '@testing-library/react-native';
import { ThemedSwitch } from '../src/components/ThemedSwitch.android';

jest.mock('../src/components/Themed', () => ({
  useRuntimeThemeColors: () => ({
    textTertiary: '#999999',
    primary: '#0084ff',
    onPrimary: '#ffffff',
  }),
}));
jest.mock('react-native-reanimated', () => {
  const react = jest.requireActual('react');
  return {
    __esModule: true,
    default: { View: jest.requireActual('react-native').View },
    useSharedValue: (value: unknown) => react.useRef({ value }).current,
    useAnimatedStyle: (factory: () => unknown) => factory(),
    withTiming: (value: unknown) => value,
    interpolateColor: (value: number, _from: number[], colors: string[]) =>
      colors[value],
  };
});

test('the drawn switch reports its state and asks for the opposite one', async () => {
  const onValueChange = jest.fn();
  const host = await render(
    <ThemedSwitch
      accessibilityLabel="公开收藏夹"
      value={false}
      onValueChange={onValueChange}
    />,
  );
  const control = host.getByRole('switch', { name: '公开收藏夹' });
  expect(control).not.toBeChecked();
  await fireEvent.press(control);
  expect(onValueChange).toHaveBeenLastCalledWith(true);

  // Nothing moves until the owner accepts the change.
  expect(host.getByRole('switch')).not.toBeChecked();
  await host.rerender(
    <ThemedSwitch
      accessibilityLabel="公开收藏夹"
      value
      onValueChange={onValueChange}
    />,
  );
  expect(host.getByRole('switch')).toBeChecked();
  await fireEvent.press(host.getByRole('switch'));
  expect(onValueChange).toHaveBeenLastCalledWith(false);
});

test('a disabled switch cannot be pressed', async () => {
  const onValueChange = jest.fn();
  const host = await render(
    <ThemedSwitch value={false} disabled onValueChange={onValueChange} />,
  );
  expect(host.getByRole('switch')).toBeDisabled();
  await fireEvent.press(host.getByRole('switch'));
  expect(onValueChange).not.toHaveBeenCalled();
});
