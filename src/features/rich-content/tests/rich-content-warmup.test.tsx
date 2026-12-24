import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { RichTextNativeViewProps } from '../../../../modules/zhihu-rich-text';
import { RichContentWarmup } from '../components/RichContentWarmup';
import type { RichTextFlow } from '../richText';

let mockNativeAvailable = true;
const mockNativeViews = new Map<string, RichTextNativeViewProps>();
const mockWarmCommonGlyphs = jest.fn();

jest.mock('../../../../modules/zhihu-rich-text', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    isRichTextNativeAvailable: () => mockNativeAvailable,
    warmCommonGlyphs: (fontSize: number) => mockWarmCommonGlyphs(fontSize),
    RichTextNativeView: (props: RichTextNativeViewProps) => {
      const flow = JSON.parse(props.flowJson) as RichTextFlow;
      react.useEffect(() => {
        mockNativeViews.set(flow.id, props);
        return () => {
          mockNativeViews.delete(flow.id);
        };
      });
      return react.createElement(native.View, { testID: 'native-flow' });
    },
  };
});
jest.mock('../../../components/Themed', () => ({
  useRuntimeThemeColors: () => ({
    text: '#111111',
    textSecondary: '#111111',
    link: '#111111',
    backgroundSecondary: '#ffffff',
    border: '#ffffff',
  }),
}));
jest.mock('../../../store/useSettingsStore', () => ({
  useSettingsStore: (
    select?: (state: Record<string, unknown>) => unknown,
  ): unknown => {
    const state = {
      fontSizeScale: 1.5,
      lineHeightScale: 1.5,
      imageLoadingMode: 'auto',
    };
    return select ? select(state) : state;
  },
}));

const flows = () =>
  screen.queryAllByTestId('native-flow', { includeHiddenElements: true });
const pass = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(() => {
  jest.useFakeTimers();
  mockNativeAvailable = true;
  mockNativeViews.clear();
  mockWarmCommonGlyphs.mockClear();
  globalThis.requestIdleCallback = ((callback: () => void) =>
    setTimeout(callback, 0)) as unknown as typeof requestIdleCallback;
  globalThis.cancelIdleCallback = ((id: number) =>
    clearTimeout(id)) as typeof cancelIdleCallback;
});
afterEach(() => {
  jest.useRealTimers();
});

test('启动时不抢首页，停一会儿才排一段正文，排完就撤掉', async () => {
  await render(<RichContentWarmup />);
  await pass(300);
  expect(flows()).toHaveLength(0);

  await pass(3000);
  expect(flows()).toHaveLength(1);
  // 读屏不能读到这段文字。
  expect(screen.queryAllByTestId('native-flow')).toHaveLength(0);

  await fireEvent(
    screen.getByTestId('native-content-layout', {
      includeHiddenElements: true,
    }),
    'layout',
    { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 40 } } },
  );
  const [view] = [...mockNativeViews.values()];
  const flow = JSON.parse(view.flowJson) as RichTextFlow;
  // 样例排好前控件和字体还没就绪，不去量常用字。
  expect(mockWarmCommonGlyphs).not.toHaveBeenCalled();
  await act(async () => {
    view.onHeightChange?.({
      flowId: flow.id,
      textVersion: flow.textVersion,
      layoutKey: view.layoutKey,
      height: 40,
    });
  });
  await pass(500);
  expect(flows()).toHaveLength(0);
  // 系统按字号缓存量过的字，字号和正文不一样就白量了。
  const { fontSize } = JSON.parse(view.configJson) as { fontSize: number };
  expect(mockWarmCommonGlyphs.mock.calls).toEqual([[fontSize]]);

  await screen.rerender(<RichContentWarmup />);
  await pass(10000);
  expect(flows()).toHaveLength(0);
  expect(mockWarmCommonGlyphs).toHaveBeenCalledTimes(1);
});

test('正文一直没排好也会撤掉', async () => {
  await render(<RichContentWarmup />);
  await pass(3000);
  expect(flows()).toHaveLength(1);
  await pass(5000);
  expect(flows()).toHaveLength(0);
});

test('没有原生正文控件时什么也不排', async () => {
  mockNativeAvailable = false;
  await render(<RichContentWarmup />);
  await pass(5000);
  expect(screen.toJSON()).toBeNull();
  expect(mockWarmCommonGlyphs).not.toHaveBeenCalled();
});
