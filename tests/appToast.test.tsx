import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  Keyboard,
  type KeyboardEvent,
  Platform,
  StyleSheet,
} from 'react-native';
import { AppToastHost } from '../src/components/AppToastHost';
import { useToastStore } from '../src/store/useToastStore';
import { showToast } from '../src/utils/toast';

const mockGlass = jest.fn(() => false);
jest.mock('../src/components/surfaces/FloatingSurface', () => ({
  useIsLiquidGlassActive: () => mockGlass(),
}));
jest.mock('../src/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('expo-glass-effect', () => ({
  GlassView: jest.requireActual('react-native').View,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }),
}));
jest.mock('../src/components/Themed', () => {
  const { Text, View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return { Text, View, useRuntimeThemeColors: () => ({}) };
});

const pass = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
const show = (...args: Parameters<typeof showToast>) =>
  act(async () => showToast(...args));

beforeEach(() => {
  jest.useFakeTimers();
  mockGlass.mockReturnValue(false);
  jest.replaceProperty(Platform, 'OS', 'ios');
  useToastStore.setState({ toast: null, hosts: [] });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('同一时刻只有一条提示，新的替换旧的，到时间自己消失', async () => {
  await render(<AppToastHost />);
  await show('已收藏', 'long');
  await pass(1500);
  await show('已移出');
  expect(screen.queryByText('已收藏')).toBeNull();
  expect(screen.getByText('已移出')).toBeTruthy();

  // 旧提示的计时不能把新提示提前关掉。
  await pass(1700);
  expect(screen.getByText('已移出')).toBeTruthy();
  await pass(2000);
  expect(screen.queryByText('已移出')).toBeNull();
});

test('提示右边的按钮点了就执行，提示随即收起', async () => {
  const onPress = jest.fn();
  await render(<AppToastHost />);
  await show('已收藏', 'long', { label: '修改', onPress });
  await fireEvent.press(screen.getByText('修改'));
  expect(onPress).toHaveBeenCalledTimes(1);
  await pass(500);
  expect(screen.queryByText('已收藏')).toBeNull();
});

test('没有按钮的提示不挡住它下面的点击', async () => {
  await render(<AppToastHost />);
  await show('已复制');
  expect(screen.getByTestId('app-toast').props.pointerEvents).toBe('none');
  await show('已收藏', 'long', { label: '修改', onPress: jest.fn() });
  expect(screen.getByTestId('app-toast').props.pointerEvents).toBe('box-none');
});

test('弹窗打开时提示画在弹窗里，弹窗关掉后回到页面上', async () => {
  const tree = (modal: boolean) => (
    <>
      <AppToastHost key="page" />
      {modal ? <AppToastHost key="modal" /> : null}
    </>
  );
  await render(tree(true));
  await show('评论失败');
  expect(screen.getAllByText('评论失败')).toHaveLength(1);
  expect(useToastStore.getState().hosts).toHaveLength(2);
  await screen.rerender(tree(false));
  expect(screen.getAllByText('评论失败')).toHaveLength(1);
});

test('键盘弹出时提示在键盘上方，收起后回到原处', async () => {
  const listeners = new Map<string, (event: KeyboardEvent) => void>();
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((
    name: string,
    listener: (event: KeyboardEvent) => void,
  ) => {
    listeners.set(name, listener);
    return { remove: () => listeners.delete(name) };
  }) as unknown as typeof Keyboard.addListener);
  const bottom = () =>
    StyleSheet.flatten(screen.getByTestId('app-toast').props.style).bottom;
  await render(<AppToastHost />);
  await show('评论失败', 'long');
  const resting = bottom();

  const keyboard = { screenX: 0, screenY: 900, width: 400, height: 434 };
  await act(async () => {
    for (const [name, listener] of listeners) {
      if (name.endsWith('Show'))
        listener({ endCoordinates: keyboard } as KeyboardEvent);
    }
  });
  expect(bottom()).toBeGreaterThan(keyboard.height);

  await act(async () => {
    for (const [name, listener] of listeners) {
      if (name.endsWith('Hide'))
        listener({ endCoordinates: keyboard } as KeyboardEvent);
    }
  });
  expect(bottom()).toBe(resting);
});

test('Android 普通提示使用系统时长，带按钮的收藏提示仍可操作', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const { ToastAndroid } =
    jest.requireActual<typeof import('react-native')>('react-native');
  const system = jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
  await render(<AppToastHost />);
  await show('已复制');
  await show('保存成功', 'long');
  expect(system).toHaveBeenCalledWith('已复制', ToastAndroid.SHORT);
  expect(system).toHaveBeenCalledWith('保存成功', ToastAndroid.LONG);
  expect(screen.queryByTestId('app-toast')).toBeNull();
  const onPress = jest.fn();
  await show('已收藏', 'long', { label: '修改', onPress });
  await fireEvent.press(screen.getByText('修改'));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(system).toHaveBeenCalledTimes(2);
  await show('已收藏', 'long', { label: '修改', onPress });
  expect(screen.getByText('修改')).toBeTruthy();
  await show('已取消收藏');
  expect(useToastStore.getState().toast).toBeNull();
  await pass(500);
  expect(screen.queryByTestId('app-toast')).toBeNull();
  expect(system).toHaveBeenLastCalledWith('已取消收藏', ToastAndroid.SHORT);
});

test.each([true, false])(
  'iOS 玻璃效果启用状态为 %s 时提示仍可见且可操作',
  async (enabled) => {
    mockGlass.mockReturnValue(enabled);
    await render(<AppToastHost />);
    const onPress = jest.fn();
    await show('已收藏', 'long', { label: '修改', onPress });
    expect(!!screen.queryByTestId('toast-glass')).toBe(enabled);
    expect(screen.getByText('已收藏')).toBeTruthy();
    await fireEvent.press(screen.getByText('修改'));
    expect(onPress).toHaveBeenCalledTimes(1);
  },
);
