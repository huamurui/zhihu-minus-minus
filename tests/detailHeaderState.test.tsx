import { act, renderHook } from '@testing-library/react-native';
import { useDetailHeaderState } from '../src/hooks/useDetailHeaderState';

jest.mock('react-native-reanimated', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  return {
    useSharedValue: (value: unknown) => react.useRef({ value }).current,
    runOnJS: (fn: unknown) => fn,
  };
});
jest.mock('react-native-worklets', () => ({
  runOnUISync: <T,>(fn: () => T) => fn(),
}));

test('only a reversal reveals a question title, and old list events cannot reveal it again', async () => {
  const host = await renderHook(
    (scope: string) => useDetailHeaderState(scope),
    { initialProps: 'a' },
  );
  const first = host.result.current;
  await act(() => first.onHeaderLayout(140));
  await act(() => first.onScrollOffset(350, 600));
  expect(host.result.current.collapsed).toBe(false);
  await act(() => first.onScrollOffset(250, 600));
  expect(host.result.current.collapsed).toBe(true);
  await act(() => first.onHeaderLayout(300));
  expect(host.result.current.collapsed).toBe(false);
  await act(() => first.onScrollOffset(500, 600));
  await act(() => first.onScrollOffset(400, 600));
  expect(host.result.current.collapsed).toBe(true);
  await host.rerender('b');
  expect(host.result.current.collapsed).toBe(false);
  await host.rerender('a');
  await act(() => {
    first.onHeaderLayout(10);
    first.onScrollOffset(500, 600);
    first.onScrollOffset(300, 600);
  });
  expect(host.result.current.headerProgress.value).toBe(0);
});
