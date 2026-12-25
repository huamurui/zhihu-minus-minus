import { act, render } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import {
  QUESTION_DETAIL_TEXT_STYLE,
  QuestionDetailContent,
  QuestionDetailSummary,
  useShortQuestionDetail,
} from '../src/components/QuestionDetailContent';
import { Text } from '../src/components/Themed';
import type {
  RichContentLeadingParagraph,
  ZhihuContentProps,
} from '../src/features/rich-content';
import { createRichContentMetrics } from '../src/features/rich-content/presentation';
import { useSettingsStore } from '../src/store/useSettingsStore';

let mockLeading: readonly RichContentLeadingParagraph[] = [];

const mockRichContent = jest.fn(
  ({ renderPlaceholder }: ZhihuContentProps) =>
    renderPlaceholder?.('text-layout', mockLeading) ?? null,
);

const { measure } = jest.requireActual(
  '@react-native/jest-preset/jest/MockNativeMethods',
).default as { measure: jest.Mock };

let mockNativeAvailable = true;

jest.mock('../src/features/rich-content', () => ({
  isRichTextNativeAvailable: () => mockNativeAvailable,
  useSlideTransform: jest.requireActual(
    '../src/features/rich-content/components/collapseMotion',
  ).useSlideTransform,
  CollapseSlideView: jest.requireActual(
    '../src/features/rich-content/components/CollapseSlideView',
  ).CollapseSlideView,
  RICH_CONTENT_BODY_FONT_SIZE: jest.requireActual(
    '../src/features/rich-content/presentation',
  ).RICH_CONTENT_BODY_FONT_SIZE,
  withTextGaps: jest.requireActual('../src/features/rich-content/textSpacing')
    .withTextGaps,
  ZhihuContent: (props: ZhihuContentProps) => mockRichContent(props),
}));

test('the expanded description renders its body text at the collapsed size', async () => {
  await render(
    <QuestionDetailContent content="<p>合成问题描述</p>" questionId="q1" />,
  );
  const props = mockRichContent.mock.calls.at(-1)?.[0];
  expect(props).toMatchObject({
    content: '<p>合成问题描述</p>',
    objectId: 'q1',
    type: 'question',
  });
  const { body } = createRichContentMetrics(
    props?.fontSizeScale ?? Number.NaN,
    props?.lineHeightScale ?? Number.NaN,
  );
  expect(body.fontSize).toBeCloseTo(QUESTION_DETAIL_TEXT_STYLE.fontSize);
  expect(body.lineHeight).toBeCloseTo(QUESTION_DETAIL_TEXT_STYLE.lineHeight);
});

test('the expanded description keeps the reading size and line height settings', async () => {
  const initial = useSettingsStore.getState();
  useSettingsStore.setState({ fontSizeScale: 1.2, lineHeightScale: 2 });
  try {
    await render(
      <QuestionDetailContent content="<p>合成问题描述</p>" questionId="q1" />,
    );
    const props = mockRichContent.mock.calls.at(-1)?.[0];
    const { body } = createRichContentMetrics(
      props?.fontSizeScale ?? Number.NaN,
      props?.lineHeightScale ?? Number.NaN,
    );
    // The collapsed summary goes through Themed.Text with the same settings.
    expect(body.fontSize).toBeCloseTo(
      QUESTION_DETAIL_TEXT_STYLE.fontSize * 1.2,
    );
    expect(body.lineHeight).toBeCloseTo(
      (QUESTION_DETAIL_TEXT_STYLE.lineHeight * 1.2 * 2) / 1.5,
    );
  } finally {
    useSettingsStore.setState({
      fontSizeScale: initial.fontSizeScale,
      lineHeightScale: initial.lineHeightScale,
    });
  }
});

test.each([
  [5, true],
  [6, false],
])(
  'knows before the first frame whether %i lines are short',
  async (lines, short) => {
    const line =
      QUESTION_DETAIL_TEXT_STYLE.lineHeight *
      Dimensions.get('window').fontScale;
    measure.mockImplementation((callback) =>
      callback(0, 0, 320, line * lines, 0, 0),
    );
    function Detail() {
      const { isShort, probe } = useShortQuestionDetail('<p>合成问题描述</p>');
      return (
        <>
          {probe}
          <Text>{isShort ? '全文' : '可折叠'}</Text>
        </>
      );
    }
    try {
      // No text layout event arrives here: the first frame has to be right already.
      const host = await render(<Detail />);
      expect(host.queryByText(short ? '全文' : '可折叠')).toBeTruthy();
    } finally {
      measure.mockReset();
    }
  },
);

test.each([
  ['合成问题描述', '全文'],
  ['很长的合成问题描述，'.repeat(60), '可折叠'],
])(
  'goes by the length of the text while it is not measured yet',
  async (text, expected) => {
    // The first frame can be drawn before the measurement arrives.
    function Detail() {
      const { isShort, probe } = useShortQuestionDetail(`<p>${text}</p>`);
      return (
        <>
          {probe}
          <Text>{isShort ? '全文' : '可折叠'}</Text>
        </>
      );
    }
    const host = await render(<Detail />);
    expect(host.getByText(expected)).toBeTruthy();
  },
);

test('the summary stays in place of the expanded body until its layout is ready', async () => {
  // Without it the renderer shows grey placeholder bars for a few frames.
  const host = await render(
    <QuestionDetailContent
      content="<p>合成问题描述</p>"
      questionId="q1"
      summary="合成摘要"
    />,
  );
  expect(host.getByText('合成摘要')).toBeVisible();
});

test('the summary uses the same text colour as the expanded body', async () => {
  const host = await render(
    <>
      <QuestionDetailSummary text="合成摘要" />
      <Text>正文颜色</Text>
    </>,
  );
  const colorOf = (text: string) =>
    StyleSheet.flatten(host.getByText(text).props.style).color;
  expect(colorOf('合成摘要')).toBe(colorOf('正文颜色'));
});

test('the summary spaces Chinese and numbers like the expanded body', async () => {
  const initial = useSettingsStore.getState();
  try {
    useSettingsStore.setState({ autoSpacing: true });
    const spaced = await render(<QuestionDetailSummary text="从2011年开始" />);
    expect(spaced.getByText('从\u200a2011\u200a年开始')).toBeVisible();
    await spaced.unmount();

    useSettingsStore.setState({ autoSpacing: false });
    const plain = await render(<QuestionDetailSummary text="从2011年开始" />);
    expect(plain.getByText('从2011年开始')).toBeVisible();
  } finally {
    useSettingsStore.setState({ autoSpacing: initial.autoSpacing });
  }
});

describe('the collapsed description', () => {
  const collapsedView = (collapsed: boolean) => (
    <QuestionDetailContent
      content="<p>第一段</p><p>第二段</p>"
      questionId="q1"
      summary="第一段 第二段"
      collapsed={collapsed}
    />
  );
  const reportLines = (lines: readonly number[]) =>
    act(() => mockRichContent.mock.calls.at(-1)?.[0].onFirstLines?.(lines));

  beforeEach(() => {
    mockNativeAvailable = true;
    mockRichContent.mockClear();
  });

  test('is the expanded body cut below its third line', async () => {
    const host = await render(collapsedView(true));
    const body = host.getByTestId('question-detail-body');
    await reportLines([22, 58, 80, 102]);
    expect(body).toHaveStyle({ maxHeight: 80 });
    // 'hidden' would also squeeze the text inside, and its lines would be miscounted.
    expect(StyleSheet.flatten(body.props.style)?.overflow).toBe('scroll');

    await host.rerender(collapsedView(false));
    // The same body stays mounted, so no line is laid out again.
    expect(host.getByTestId('question-detail-body')).toBe(body);
    expect(StyleSheet.flatten(body.props.style)?.maxHeight).toBeUndefined();
  });

  test('shows the same paragraphs, cut at the same place, while the body is measured', async () => {
    mockLeading = [
      { text: '第一段', marginTop: 0, marginBottom: 14 },
      { text: '第二段', marginTop: 0, marginBottom: 0 },
    ];
    // Two lines, then three: the third line shown opens the second paragraph.
    const line =
      QUESTION_DETAIL_TEXT_STYLE.lineHeight *
      Dimensions.get('window').fontScale;
    const heights = [line * 2, line * 3];
    measure.mockImplementation((callback) =>
      callback(0, 0, 320, heights.shift(), 0, 0),
    );
    try {
      const host = await render(collapsedView(true));
      expect(host.queryByText('第一段 第二段')).toBeNull();
      expect(host.getByText('第一段')).toBeVisible();
      expect(host.getByText('第二段')).toBeVisible();
      const body = host.getByTestId('question-detail-body');
      expect(body).toHaveStyle({ maxHeight: line * 3 + 14 });

      // The body's own lines replace the estimate once they are known.
      await reportLines([20, 40, 75]);
      expect(body).toHaveStyle({ maxHeight: 75 });
    } finally {
      mockLeading = [];
      measure.mockReset();
    }
  });

  test('leaves what it does not show unmounted until it opens', async () => {
    const tail = () => {
      const props = mockRichContent.mock.calls.at(-1)?.[0];
      return [props?.progressive, props?.pauseProgressiveTail];
    };
    const host = await render(collapsedView(true));
    expect(tail()).toEqual(['leading', true]);
    await host.rerender(collapsedView(false));
    expect(tail()).toEqual(['leading', false]);
  });

  test('a description that starts open is laid out in one go', async () => {
    const host = await render(collapsedView(false));
    await host.rerender(collapsedView(true));
    expect(mockRichContent.mock.calls.at(-1)?.[0].progressive).toBe(false);
  });

  test('ends after the leading text when it has fewer lines', async () => {
    const host = await render(collapsedView(true));
    await reportLines([22]);
    expect(host.getByTestId('question-detail-body')).toHaveStyle({
      maxHeight: 22,
    });
  });

  test('shows the summary when the body has no leading lines to cut', async () => {
    const host = await render(collapsedView(true));
    await reportLines([]);
    expect(host.queryByTestId('question-detail-body')).toBeNull();
    expect(host.getByText('第一段 第二段')).toBeVisible();

    await host.rerender(collapsedView(false));
    expect(host.getByTestId('question-detail-body')).toBeTruthy();
  });

  test('shows the summary without the native text module', async () => {
    mockNativeAvailable = false;
    const host = await render(collapsedView(true));
    expect(mockRichContent).not.toHaveBeenCalled();
    expect(host.getByText('第一段 第二段')).toBeVisible();
  });
});
