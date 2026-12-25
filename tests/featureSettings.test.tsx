import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Directory } from 'expo-file-system';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import FeatureSettings from '../src/app/settings/features';
import {
  type AppSettings,
  useSettingsStore,
} from '../src/store/useSettingsStore';

jest.mock('@/components/icons/Icon', () => ({
  Icon: jest.requireActual('react-native').View,
}));
jest.mock('expo-file-system', () => ({
  Directory: { pickDirectoryAsync: jest.fn() },
}));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../src/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/utils/haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../src/store/useSettingsStore', () => ({
  useSettingsStore: jest
    .requireActual('zustand')
    .create((set: (settings: Partial<AppSettings>) => void) => ({
      enableBrowseHistory: true,
      enablePrivateMessaging: false,
      doubleTapAction: undefined,
      videoDirectory: null,
      updateSettings: set,
    })),
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));

beforeEach(() => {
  useSettingsStore.setState({
    enableBrowseHistory: true,
    enablePrivateMessaging: false,
    doubleTapAction: undefined,
    videoDirectory: null,
  });
});

test('each double-tap chip applies immediately without a save step', async () => {
  const host = await render(<FeatureSettings />);

  // Nothing selected while the action is still unset.
  expect(useSettingsStore.getState().doubleTapAction).toBeUndefined();
  expect(host.getByRole('radio', { name: '点赞' })).toBeTruthy();

  await fireEvent.press(host.getByRole('radio', { name: '点赞' }));
  expect(useSettingsStore.getState().doubleTapAction).toBe('like');

  await fireEvent.press(host.getByRole('radio', { name: '评论区' }));
  expect(useSettingsStore.getState().doubleTapAction).toBe('comments');

  await fireEvent.press(host.getByRole('radio', { name: '关闭' }));
  expect(useSettingsStore.getState().doubleTapAction).toBe('off');
});

test.each([
  ['列表预加载', '提前加载下一页，会略微增加流量和耗电。'],
  [
    '多页同时加载',
    '个人主页的列表一次请求三页；未开列表预加载时，推荐流提前请求下一页。会略微增加流量和耗电，也可能更容易触发知乎验证。',
  ],
])('the %s question mark shows and hides its note', async (label, note) => {
  const host = await render(<FeatureSettings />);
  const help = host.getByRole('button', { name: `${label}说明` });
  expect(host.queryByText(note)).toBeNull();
  await fireEvent.press(help);
  expect(host.getByText(note)).toBeTruthy();
  expect(help).toBeExpanded();
  await fireEvent.press(help);
  expect(host.queryByText(note)).toBeNull();
});

describe('视频保存位置', () => {
  const FOLDER =
    'content://com.android.externalstorage.documents/tree/primary%3AMovies%2Fcats';
  const pick = jest.mocked(Directory.pickDirectoryAsync);
  const systemOS = Platform.OS;

  beforeEach(() => {
    Platform.OS = 'android';
    pick.mockReset();
  });
  afterEach(() => {
    Platform.OS = systemOS;
  });

  test('选「指定目录」会打开系统的目录选择，选完就用它', async () => {
    pick.mockResolvedValue({ uri: FOLDER } as Directory);
    const host = await render(<FeatureSettings />);
    await fireEvent.press(host.getByRole('radio', { name: '指定目录' }));
    await waitFor(() => expect(host.getByText('Movies/cats')).toBeTruthy());
    expect(useSettingsStore.getState().videoDirectory).toBe(FOLDER);
  });

  test('没选就返回时，保持原来的设置', async () => {
    pick.mockRejectedValue(new Error('cancelled'));
    const host = await render(<FeatureSettings />);
    await fireEvent.press(host.getByRole('radio', { name: '指定目录' }));
    await waitFor(() => expect(pick).toHaveBeenCalledTimes(1));
    expect(useSettingsStore.getState().videoDirectory).toBeNull();
    expect(
      host.getByRole('radio', { name: '相册' }).props.accessibilityState,
    ).toMatchObject({ checked: true });
  });

  test('已经指定时可以换一个，也可以改回相册', async () => {
    useSettingsStore.setState({ videoDirectory: FOLDER });
    pick.mockResolvedValue({
      uri: FOLDER.replace('cats', 'dogs'),
    } as Directory);
    const host = await render(<FeatureSettings />);
    await fireEvent.press(
      host.getByRole('button', { name: '更换目录，现在是 Movies/cats' }),
    );
    await waitFor(() => expect(host.getByText('Movies/dogs')).toBeTruthy());
    expect(pick).toHaveBeenCalledWith(FOLDER);
    await fireEvent.press(host.getByRole('radio', { name: '相册' }));
    expect(useSettingsStore.getState().videoDirectory).toBeNull();
    expect(host.queryByText('Movies/dogs')).toBeNull();
  });

  test('iOS 只能存相册，不显示这个选项', async () => {
    Platform.OS = 'ios';
    const host = await render(<FeatureSettings />);
    expect(host.queryByText('视频保存到')).toBeNull();
  });
});
