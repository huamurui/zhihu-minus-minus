import { act, renderHook } from '@testing-library/react-native';
import type { SharedValue } from 'react-native-reanimated';
import { useTabStripFollow } from '../src/hooks/useTabStripFollow';
import { mockStripScrollTo } from './reactiveReanimated';

jest.mock('react-native-reanimated', () =>
  jest
    .requireActual<typeof import('./reactiveReanimated')>(
      './reactiveReanimated',
    )
    .createReactiveReanimated(),
);

beforeEach(() => mockStripScrollTo.mockClear());

/** 八个 90 宽的标签，一屏放得下四个。 */
async function setup(initialPage = 0) {
  const { useSharedValue } = jest.requireMock('react-native-reanimated');
  const host = await renderHook(() => {
    const progress: SharedValue<number> = useSharedValue(initialPage);
    return { progress, strip: useTabStripFollow(progress, 8) };
  });
  const { progress, strip } = host.result.current;
  const measure = (count = 8, width = 90) =>
    act(async () => {
      strip.setViewportWidth(360);
      strip.setContentWidth(8 * width);
      for (let index = 0; index < count; index += 1)
        strip.setTabLayout(index, index * width, width);
    });
  const swipeTo = (page: number) =>
    act(async () => {
      progress.value = page;
    });
  const dragStripTo = (x: number) =>
    act(async () => {
      (strip.onScroll as unknown as (event: object) => void)({
        nativeEvent: { contentOffset: { x, y: 0 } },
      });
    });
  return { measure, swipeTo, dragStripTo };
}

test('翻页到一半，标签栏也走到一半', async () => {
  const { measure, swipeTo } = await setup(2);
  await measure();
  expect(mockStripScrollTo).not.toHaveBeenCalled();
  await swipeTo(2.5);
  expect(mockStripScrollTo).toHaveBeenLastCalledWith(45);
  await swipeTo(3);
  expect(mockStripScrollTo).toHaveBeenLastCalledWith(90);
});

test('标签还没全部量完时不动，量完以后把开始就选中的标签露出来', async () => {
  const { measure } = await setup(6);
  await measure(7);
  expect(mockStripScrollTo).not.toHaveBeenCalled();
  await measure();
  expect(mockStripScrollTo).toHaveBeenLastCalledWith(360);
});

test('数量加载出来让标签变宽以后，选中的标签仍然露着', async () => {
  const { measure, swipeTo } = await setup(2);
  await measure();
  await swipeTo(3);
  mockStripScrollTo.mockClear();
  await measure(8, 110);
  expect(mockStripScrollTo).toHaveBeenLastCalledWith(5 * 110 - 360);
});

test('自己拨过标签栏以后再翻页，从拨到的位置接着走', async () => {
  const { measure, swipeTo, dragStripTo } = await setup(0);
  await measure();
  await dragStripTo(300);
  mockStripScrollTo.mockClear();
  await swipeTo(0.5);
  expect(mockStripScrollTo).toHaveBeenLastCalledWith(150);
});
