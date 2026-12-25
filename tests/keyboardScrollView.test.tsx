import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { type ScrollViewInstance, StyleSheet, TextInput } from 'react-native';
import { KeyboardScrollView } from '../src/components/KeyboardScrollView';
import type { KeyboardOverlap } from '../src/hooks/useKeyboardOverlap';

let mockOnOverlap: (change: KeyboardOverlap) => void;
jest.mock('../src/hooks/useKeyboardOverlap', () => ({
  useKeyboardOverlap: (handlers: { onOverlapChange: typeof mockOnOverlap }) => {
    mockOnOverlap = handlers.onOverlapChange;
    return { containerRef: { current: null }, onContainerLayout: () => {} };
  },
}));
jest.mock('react-native-reanimated', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const { View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View },
    // 改 value 就重新渲染，等于界面线程上的那次更新。
    useSharedValue: (initial: number) => {
      const [value, setValue] = react.useState(initial);
      return {
        get value() {
          return value;
        },
        set value(next: number) {
          setValue(next);
        },
      };
    },
    useAnimatedStyle: (compute: () => object) => compute(),
    withTiming: (value: number) => value,
  };
});

/** 页面占屏幕 100 到 800，键盘上沿在 500。 */
const PAGE = { y: 100, height: 700 };
const KEYBOARD_TOP = 500;
const OVERLAP = PAGE.y + PAGE.height - KEYBOARD_TOP;

// ScrollView 的假方法是所有用例共用的。
beforeEach(() => jest.clearAllMocks());

async function open() {
  const ref = createRef<ScrollViewInstance>();
  await render(
    <KeyboardScrollView ref={ref} testID="scroll">
      <TextInput testID="input" multiline />
    </KeyboardScrollView>,
  );
  const scrollTo = jest
    .spyOn(ref.current as ScrollViewInstance, 'scrollTo')
    .mockImplementation(() => {});
  return scrollTo;
}
const layout = (height: number) =>
  fireEvent(screen.getByTestId('scroll'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height } },
  });
const touch = (pageY: number) =>
  fireEvent(screen.getByTestId('scroll'), 'touchEnd', {
    nativeEvent: { pageY },
  });
const showKeyboard = () =>
  act(async () =>
    mockOnOverlap({ overlap: OVERLAP, duration: 0, keyboardTop: KEYBOARD_TOP }),
  );

test('滚动区域止于键盘上沿，收起后恢复', async () => {
  await open();
  const padding = () =>
    StyleSheet.flatten(screen.getByTestId('keyboard-safe-area').props.style)
      .paddingBottom;
  expect(padding()).toBe(0);
  await showKeyboard();
  expect(padding()).toBe(OVERLAP);
  await act(async () => mockOnOverlap({ overlap: 0, duration: 0 }));
  expect(padding()).toBe(0);
});

test('点的那一行会被键盘挡住时，滚到键盘上面', async () => {
  const scrollTo = await open();
  await layout(PAGE.height);
  await fireEvent.scroll(screen.getByTestId('scroll'), {
    nativeEvent: { contentOffset: { x: 0, y: 200 } },
  });
  await touch(700);
  await showKeyboard();
  // 滚动区域还没变矮，这时滚会被夹在旧的最大位置上。
  expect(scrollTo).not.toHaveBeenCalled();
  await layout(PAGE.height - OVERLAP);

  const target = scrollTo.mock.lastCall?.[0] as { y: number };
  const lineOnScreen = 700 - (target.y - 200);
  expect(lineOnScreen).toBeLessThan(KEYBOARD_TOP);
  expect(lineOnScreen).toBeGreaterThan(PAGE.y);
});

test('点的那一行本来就在键盘上面时不动', async () => {
  const scrollTo = await open();
  await layout(PAGE.height);
  await touch(200);
  await showKeyboard();
  await layout(PAGE.height - OVERLAP);
  expect(scrollTo).not.toHaveBeenCalled();
});

test('键盘打开后自己滚走了，高度再变也不拉回来', async () => {
  const scrollTo = await open();
  await layout(PAGE.height);
  await touch(700);
  await showKeyboard();
  await layout(PAGE.height - OVERLAP);
  scrollTo.mockClear();
  await fireEvent(screen.getByTestId('scroll'), 'scrollBeginDrag', {
    nativeEvent: { contentOffset: { x: 0, y: 0 } },
  });
  await layout(PAGE.height - OVERLAP - 40);
  expect(scrollTo).not.toHaveBeenCalled();
});

test('滚到位以后继续写，键盘高度再变也不拉回来', async () => {
  const scrollTo = await open();
  await layout(PAGE.height);
  await touch(700);
  await showKeyboard();
  await layout(PAGE.height - OVERLAP);
  const target = scrollTo.mock.lastCall?.[0] as { y: number };
  const scroll = (y: number) =>
    fireEvent.scroll(screen.getByTestId('scroll'), {
      nativeEvent: { contentOffset: { x: 0, y } },
    });
  await scroll(target.y);
  // 打了很多行，系统带着光标往下滚；然后换成更高的表情面板。
  await scroll(target.y + 300);
  scrollTo.mockClear();
  await layout(PAGE.height - OVERLAP - 40);
  expect(scrollTo).not.toHaveBeenCalled();
});

test('内容不够滚到目标时，写出新的一行就不再等', async () => {
  const scrollTo = await open();
  await layout(PAGE.height);
  await fireEvent(screen.getByTestId('scroll'), 'contentSizeChange', 400, 900);
  await touch(700);
  await showKeyboard();
  await layout(PAGE.height - OVERLAP);
  expect(scrollTo).toHaveBeenCalled();
  await fireEvent(screen.getByTestId('scroll'), 'contentSizeChange', 400, 924);
  scrollTo.mockClear();
  await layout(PAGE.height - OVERLAP - 40);
  expect(scrollTo).not.toHaveBeenCalled();
});
