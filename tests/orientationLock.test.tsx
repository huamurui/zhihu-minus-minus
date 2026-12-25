import { act, renderHook } from '@testing-library/react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useOrientationLock } from '../src/hooks/useOrientationLock';
import { useSettingsStore } from '../src/store/useSettingsStore';

jest.mock('expo-screen-orientation', () => ({
  OrientationLock: { DEFAULT: 0, PORTRAIT_UP: 3 },
  lockAsync: jest.fn(() => Promise.resolve()),
}));
const lock = jest.mocked(ScreenOrientation.lockAsync);
const { OrientationLock } = ScreenOrientation;

test('默认跟随系统旋转，打开后马上固定竖屏，关掉恢复', async () => {
  await renderHook(() => useOrientationLock());
  expect(lock).toHaveBeenLastCalledWith(OrientationLock.DEFAULT);
  await act(() =>
    useSettingsStore.getState().updateSettings({ lockPortrait: true }),
  );
  expect(lock).toHaveBeenLastCalledWith(OrientationLock.PORTRAIT_UP);
  await act(() =>
    useSettingsStore.getState().updateSettings({ lockPortrait: false }),
  );
  expect(lock).toHaveBeenLastCalledWith(OrientationLock.DEFAULT);
});
