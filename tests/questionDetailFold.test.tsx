import { act, fireEvent, render } from '@testing-library/react-native';

import { Text } from 'react-native';
import {
  QUESTION_DETAIL_SLIDE,
  type QuestionDetailList,
  QuestionDetailListContext,
  type QuestionDetailMetrics,
  useQuestionDetailFold,
} from '../src/components/questionDetailFold';

jest.mock('../src/components/answerPreviewMotion', () => ({
  useAnswerSlide: () => null,
}));
jest.mock('../src/features/rich-content', () => ({}));

const motion = {
  animated: true,
  slide: jest.fn(),
  veil: jest.fn(),
  stop: jest.fn(),
};
const shiftBy = jest.fn(() => true);
const scrollTo = jest.fn();
let viewport = { offset: 0, maxOffset: 5000, height: 800 };
let metrics: QuestionDetailMetrics | null;

const list = (extra: Partial<QuestionDetailList> = {}): QuestionDetailList => ({
  motion,
  shiftBy,
  scrollTo,
  getViewport: () => viewport,
  viewTop: 90,
  ...extra,
});

function Detail({ open = false }: { open?: boolean }) {
  const fold = useQuestionDetailFold(open);
  const { measureRef, preparing, onPrepared } = fold.content;
  measureRef.current = () => metrics;
  return (
    <>
      <Text onPress={fold.toggle}>{fold.expanded ? '收起' : '展开'}</Text>
      <Text onPress={onPrepared}>{preparing ? '在准备' : '没在准备'}</Text>
    </>
  );
}

const show = (value: QuestionDetailList | null, open = false) =>
  render(
    <QuestionDetailListContext.Provider value={value}>
      <Detail open={open} />
    </QuestionDetailListContext.Provider>,
  );

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  viewport = { offset: 0, maxOffset: 5000, height: 800 };
  metrics = { keptBottom: 300, clippedHeight: 400, lineHeight: 22 };
});
afterEach(() => jest.useRealTimers());

test('展开先把后面的正文搭好，再一次放开并滑下去', async () => {
  const host = await show(list());
  await fireEvent.press(host.getByText('展开'));
  // 正文还没搭好：仍是收起的样子，什么都不动。
  expect(host.getByText('展开')).toBeTruthy();
  expect(motion.slide).not.toHaveBeenCalled();

  metrics = { keptBottom: 300, clippedHeight: 900, lineHeight: 22 };
  await fireEvent.press(host.getByText('在准备'));
  expect(host.getByText('收起')).toBeTruthy();
  expect(motion.slide).toHaveBeenCalledTimes(1);
  expect(motion.slide).toHaveBeenCalledWith({
    id: QUESTION_DETAIL_SLIDE,
    index: -1,
    from: -900,
    to: -400,
  });
  expect(shiftBy).not.toHaveBeenCalled();
});

test('正文迟迟搭不好时，不会一直没反应', async () => {
  const host = await show(list());
  await fireEvent.press(host.getByText('展开'));
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1000);
  });
  expect(host.getByText('收起')).toBeTruthy();
});

test('连点两下只算第一下', async () => {
  const host = await show(list(), true);
  await fireEvent.press(host.getByText('收起'));
  await fireEvent.press(host.getByText('展开'));
  expect(host.getByText('没在准备')).toBeTruthy();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1000);
  });
  await fireEvent.press(host.getByText('展开'));
  expect(host.getByText('在准备')).toBeTruthy();
});

test('滚过去以后收起，列表和高度一起变，按钮上面的内容淡入', async () => {
  viewport = { offset: 900, maxOffset: 5000, height: 800 };
  metrics = { keptBottom: -100, clippedHeight: 500, lineHeight: 22 };
  const host = await show(list(), true);
  await fireEvent.press(host.getByText('收起'));
  expect(shiftBy).toHaveBeenCalledWith(-500, 500, 400);
  expect(motion.veil).toHaveBeenCalledWith(400);
  expect(motion.slide).not.toHaveBeenCalled();
});

test('列表不能同一帧移动时，至少停在对的位置', async () => {
  viewport = { offset: 900, maxOffset: 5000, height: 800 };
  metrics = { keptBottom: -100, clippedHeight: 500, lineHeight: 22 };
  const host = await show(list({ shiftBy: () => false }), true);
  await fireEvent.press(host.getByText('收起'));
  expect(scrollTo).toHaveBeenCalledWith(400);
});

test('关掉动画时落点不变，直接切换', async () => {
  viewport = { offset: 900, maxOffset: 5000, height: 800 };
  metrics = { keptBottom: -100, clippedHeight: 500, lineHeight: 22 };
  const host = await show(
    list({ motion: { ...motion, animated: false } }),
    true,
  );
  await fireEvent.press(host.getByText('收起'));
  expect(host.getByText('展开')).toBeTruthy();
  expect(shiftBy).toHaveBeenCalledWith(-500, 500, 400);
  expect(motion.slide).not.toHaveBeenCalled();
  expect(motion.veil).not.toHaveBeenCalled();
});

test('不在列表里时也能展开和收起', async () => {
  metrics = null;
  const host = await show(null, true);
  await fireEvent.press(host.getByText('收起'));
  expect(host.getByText('展开')).toBeTruthy();
});
