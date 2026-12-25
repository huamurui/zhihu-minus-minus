import { act, renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useListEndPadding } from '../src/hooks/useListEndPadding';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 20, left: 0 }),
}));

const BAR = 84;
const CLEAR = 120;

async function measure(rowsHeight: number, viewport = 800, keepClear = false) {
  const { result, rerender } = await renderHook(
    (props: { keepClear: boolean }) =>
      useListEndPadding({ hideDistance: BAR, clear: CLEAR, ...props }),
    { initialProps: { keepClear } },
  );
  const layout = (height: number) =>
    act(async () =>
      result.current.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 400, height } },
      } as Parameters<typeof result.current.onLayout>[0]),
    );
  // 系统报的内容高度包含当时的底部留白。
  const settle = async (rows: number) => {
    for (let round = 0; round < 3; round += 1) {
      await act(async () =>
        result.current.onContentSizeChange(
          400,
          rows + result.current.paddingBottom,
        ),
      );
    }
    return result.current.paddingBottom;
  };
  await layout(viewport);
  return {
    padding: await settle(rowsHeight),
    layout,
    settle,
    rerender,
    result,
  };
}

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
});
afterEach(() => jest.restoreAllMocks());

test('卡片不多但超过一屏时，底部只留系统导航栏的高度', async () => {
  // 6 张卡片约 1300 高：滑到底时底部栏已经收起。
  expect((await measure(1300)).padding).toBe(20);
});

test('内容滑不动或不够让底部栏收起时，留出底部栏的位置', async () => {
  expect((await measure(400)).padding).toBe(CLEAR);
  // 能滑的距离是 rows + 20 - 800，差 1 就不能完全收起。
  expect((await measure(863)).padding).toBe(CLEAR);
  expect((await measure(864)).padding).toBe(20);
});

test('有要点的按钮时一直留出位置', async () => {
  const list = await measure(3000, 800, true);
  expect(list.padding).toBe(CLEAR);
  await list.rerender({ keepClear: false });
  expect(await list.settle(3000)).toBe(20);
});

test('刷新后内容变短、屏幕旋转后重新判断', async () => {
  const list = await measure(1000);
  expect(list.padding).toBe(20);
  expect(await list.settle(300)).toBe(CLEAR);
  await list.layout(300);
  expect(await list.settle(500)).toBe(20);
  await list.layout(800);
  expect(list.result.current.paddingBottom).toBe(CLEAR);
});

test('iOS 保持原来的留白', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  expect((await measure(3000)).padding).toBe(CLEAR);
});
