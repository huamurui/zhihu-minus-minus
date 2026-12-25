import {
  type ComponentRef,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  isRichTextNativeAvailable,
  RICH_CONTENT_BODY_FONT_SIZE,
  type RichContentLeadingParagraph,
  useSlideTransform,
  withTextGaps,
  ZhihuContent,
} from '@/features/rich-content';
import { useSettingsStore } from '@/store/useSettingsStore';
import { htmlToFilterText } from '@/utils/feedRegex';
import { useAnswerSlide } from './answerPreviewMotion';
import {
  QUESTION_DETAIL_SLIDE,
  type QuestionDetailMetrics,
} from './questionDetailFold';
import { Text } from './Themed';

/** 纯文字描述不超过这么多行时直接全文显示，不再提供展开、收起。 */
export const QUESTION_DETAIL_AUTO_EXPAND_LINES = 5;

/** 收起时露出的行数。 */
const COLLAPSED_LINES = 3;

/** 图片、视频、表格、代码块、链接卡片排版后比纯文字高，按行数估不准。 */
const NON_TEXT_DETAIL = /<(?:img|figure|video|iframe|table|pre)\b|link-card/i;

/**
 * 判断问题描述是否短到无需折叠：用一段隐藏文字按摘要的字号和容器宽度排一次版，
 * 数出全文行数。`probe` 要放进描述所在的容器里，容器宽度变了会重新测量。
 * 第一帧偶尔赶在测出结果之前，那时先按字数估。
 */
export function useShortQuestionDetail(detail: string | undefined): {
  isShort: boolean;
  probe: ReactNode;
} {
  const plainText = useMemo(
    () =>
      detail && !NON_TEXT_DETAIL.test(detail) ? htmlToFilterText(detail) : '',
    [detail],
  );
  const text = useDetailText(plainText);
  const [measured, setMeasured] = useState<{ text: string; lines: number }>();
  const reportLines = useCallback(
    (lines: number) =>
      setMeasured((previous) =>
        previous?.text === text && previous.lines === lines
          ? previous
          : { text, lines },
      ),
    [text],
  );
  const charactersPerLine = useCharactersPerLine();
  const lines =
    measured?.text === text
      ? measured.lines
      : estimateLines(text, charactersPerLine);
  const isShort = Boolean(text) && lines <= QUESTION_DETAIL_AUTO_EXPAND_LINES;
  const probe = useMemo(
    () =>
      text ? <LineProbe key={text} text={text} onLines={reportLines} /> : null,
    [text, reportLines],
  );
  return { isShort, probe };
}

/** 描述两侧的页边距，与问题页头部的 `px-5` 一致（1rem = 14）。 */
const PAGE_PADDING = 17.5;

/** 一行大约放得下几个汉字。标点不能放在行首，每行少算一个。 */
function useCharactersPerLine(): number {
  const { width, fontScale } = useWindowDimensions();
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const fontSize =
    QUESTION_DETAIL_TEXT_STYLE.fontSize * fontSizeScale * fontScale;
  return Math.max(1, (width - PAGE_PADDING * 2) / fontSize - 1);
}

/** 按字数估行数：汉字算一个字宽，字母、数字和半角标点算大半个。 */
function estimateLines(text: string, charactersPerLine: number): number {
  let lines = 0;
  for (const paragraph of text.split('\n')) {
    let width = 0;
    for (const character of paragraph) width += character > '\u00ff' ? 1 : 0.6;
    lines += Math.max(1, Math.ceil(width / charactersPerLine));
  }
  return lines;
}

/**
 * 数一段文字排成几行。画出来之前先按高度算一次，短描述第一眼就是全文；宽度或字体变了，
 * 再由排版事件更新。
 */
function LineProbe({
  text,
  onLines,
}: {
  text: string;
  onLines: (lines: number) => void;
}) {
  const view = useRef<ComponentRef<typeof View>>(null);
  const lineHeight = useDetailLineHeight();
  useLayoutEffect(() => {
    view.current?.measure((_x, _y, _width, height) => {
      if (height > 0) onLines(Math.round(height / lineHeight));
    });
  }, [lineHeight, onLines]);
  return (
    <View
      ref={view}
      collapsable={false}
      style={styles.probe}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text
        testID="question-detail-line-probe"
        style={QUESTION_DETAIL_TEXT_STYLE}
        onTextLayout={({ nativeEvent }) => onLines(nativeEvent.lines.length)}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'scroll' },
  body: { flexShrink: 0 },
  probe: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
});

/** The line-height setting `Themed.Text` treats as unscaled. */
const THEMED_TEXT_BASE_LINE_HEIGHT_SCALE = 1.5;

/**
 * 问题描述的字号与行高。收起时的摘要和展开后的富文本共用这一组数值，
 * 展开、收起之间字号不跳变。
 */
export const QUESTION_DETAIL_TEXT_STYLE = { fontSize: 14, lineHeight: 22 };

/** 一行实际占多高：算上应用里的字号、行距设置和系统字号。 */
function useDetailLineHeight(): number {
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const lineHeightScale = useSettingsStore((state) => state.lineHeightScale);
  const { fontScale } = useWindowDimensions();
  return (
    (QUESTION_DETAIL_TEXT_STYLE.lineHeight *
      fontSizeScale *
      lineHeightScale *
      fontScale) /
    THEMED_TEXT_BASE_LINE_HEIGHT_SCALE
  );
}

/** 展开后的正文按设置在中文和英文、数字之间留空，摘要也留，同一行字不错位。 */
function useDetailText(text: string): string {
  const autoSpacing = useSettingsStore((state) => state.autoSpacing);
  return useMemo(
    () => (autoSpacing ? withTextGaps(text) : text),
    [autoSpacing, text],
  );
}

/** 有正文可展开时，摘要最多显示三行。文字颜色与展开后的正文相同。 */
export function QuestionDetailSummary({
  text,
  truncate = true,
}: {
  text: string;
  truncate?: boolean;
}) {
  const displayed = useDetailText(text);
  return (
    <Text
      numberOfLines={truncate ? COLLAPSED_LINES : undefined}
      style={QUESTION_DETAIL_TEXT_STYLE}
    >
      {displayed}
    </Text>
  );
}

/**
 * 正文量好之前先显示的开头几段。文字、断行、段间距都和正文一样，换上正文时看不出来。
 * 每行在哪里在画出来之前就量好，收起时从一开始就裁在同一处。
 */
function LeadingText({
  paragraphs,
  lineHeight,
  onLines,
}: {
  paragraphs: readonly RichContentLeadingParagraph[];
  lineHeight: number;
  onLines: (bottoms: readonly number[]) => void;
}) {
  const { fontScale } = useWindowDimensions();
  const views = useRef<(ComponentRef<typeof View> | null)[]>([]);
  useLayoutEffect(() => {
    const bottoms: number[] = [];
    let top = 0;
    paragraphs.forEach((paragraph, index) => {
      top += paragraph.marginTop;
      views.current[index]?.measure((_x, _y, _width, height) => {
        const lines =
          paragraph.blankHeight === undefined
            ? Math.round(height / lineHeight)
            : 1;
        for (let line = 1; line <= lines; line++)
          bottoms.push(top + (line * height) / lines);
        top += height;
      });
      top += paragraph.marginBottom;
    });
    if (bottoms.length > 0) onLines(bottoms);
  }, [paragraphs, lineHeight, onLines]);
  return paragraphs.map((paragraph, index) => (
    <View
      // biome-ignore lint/suspicious/noArrayIndexKey: 同一份正文的段落顺序固定，文字可能重复。
      key={index}
      ref={(view) => {
        views.current[index] = view;
      }}
      collapsable={false}
      style={{
        marginTop: paragraph.marginTop,
        marginBottom: paragraph.marginBottom,
      }}
    >
      {paragraph.blankHeight === undefined ? (
        <QuestionDetailSummary text={paragraph.text} truncate={false} />
      ) : (
        <View style={{ height: paragraph.blankHeight * fontScale }} />
      )}
    </View>
  ));
}

/**
 * 问题描述。展开和收起是同一份正文，收起时只露出前几行，样式和位置都不变。
 * 富文本刚挂载时要先测量排版，这期间用普通文字显示同样的开头几段。
 *
 * 正文以图片等开头、或只能用网页渲染时，不知道每行在哪里，收起时改用摘要。
 */
export function QuestionDetailContent({
  content,
  questionId,
  summary,
  collapsed = false,
  preparing = false,
  onPrepared,
  measureRef,
}: {
  content: string;
  questionId: string;
  /** 裁不出前几行时显示。 */
  summary?: string;
  /** 只露出前几行。 */
  collapsed?: boolean;
  /** 正要展开：还裁着，先把后面的正文搭好。 */
  preparing?: boolean;
  /** 后面的正文已经搭好，或者已经够填满屏幕。 */
  onPrepared?: () => void;
  /** 量出收起后留下多少、少掉多少。 */
  measureRef?: RefObject<(() => QuestionDetailMetrics | null) | null>;
}) {
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const lineHeightScale = useSettingsStore((state) => state.lineHeightScale);
  const native =
    useSettingsStore((state) => state.richContentRenderer) === 'native-v2' &&
    isRichTextNativeAvailable();
  const { height: screenHeight } = useWindowDimensions();
  const lineHeight = useDetailLineHeight();
  // 中途改变分批方式会重新排版，所以只看刚挂载时。
  const [startsCollapsed] = useState(collapsed);
  const [measured, setMeasured] = useState<{
    content: string;
    bottoms: readonly number[];
  }>();
  const [estimated, setEstimated] = useState<typeof measured>();
  const bottoms = [measured, estimated].find(
    (lines) => lines?.content === content,
  )?.bottoms;
  const reportLines = useCallback(
    (next: readonly number[]) => setMeasured({ content, bottoms: next }),
    [content],
  );
  const estimateLines = useCallback(
    (next: readonly number[]) => setEstimated({ content, bottoms: next }),
    [content],
  );
  const lineHeightRatio = lineHeightScale / THEMED_TEXT_BASE_LINE_HEIGHT_SCALE;
  const collapsedHeight =
    bottoms?.[Math.min(COLLAPSED_LINES, bottoms.length) - 1] ??
    COLLAPSED_LINES * lineHeight;
  const summaryOnly = collapsed && (!native || bottoms?.length === 0);

  const clipView = useRef<ComponentRef<typeof View>>(null);
  const bodyView = useRef<ComponentRef<typeof View>>(null);
  const measureBody = useCallback(() => {
    let top: number | null = null;
    let height = 0;
    clipView.current?.measureInWindow((_x, y) => {
      top = y;
    });
    bodyView.current?.measure((_x, _y, _width, measuredHeight) => {
      height = measuredHeight;
    });
    if (top === null || !(height > 0)) return null;
    const kept = Math.min(height, collapsedHeight);
    return {
      keptBottom: top + kept,
      clippedHeight: height - kept,
      lineHeight,
    };
  }, [collapsedHeight, lineHeight]);
  useLayoutEffect(() => {
    if (measureRef) measureRef.current = measureBody;
  }, [measureRef, measureBody]);

  const [readyContent, setReadyContent] = useState<string>();
  const markReady = useCallback(() => setReadyContent(content), [content]);
  const checkPrepared = useCallback(() => {
    if (!preparing) return;
    if (
      summaryOnly ||
      readyContent === content ||
      (measureBody()?.clippedHeight ?? 0) >= screenHeight
    )
      onPrepared?.();
  }, [
    preparing,
    summaryOnly,
    readyContent,
    content,
    measureBody,
    screenHeight,
    onPrepared,
  ]);
  useEffect(checkPrepared, [checkPrepared]);

  const slide = useAnswerSlide(QUESTION_DETAIL_SLIDE);
  const clip = useSlideTransform(slide);
  const text = useSlideTransform(slide, -1);
  // 滑动开始时，裁切的下边比最终位置低多少。
  const reserve = Math.max(0, slide?.from ?? 0);

  if (summaryOnly) return <QuestionDetailSummary text={summary ?? ''} />;
  return (
    <Animated.View
      ref={clipView}
      testID="question-detail-body"
      collapsable={false}
      // 收起时整块用来点开，不让链接和选字接走点击。
      pointerEvents={collapsed ? 'none' : 'auto'}
      style={[
        // 用 scroll 裁切：hidden 会把最大高度传给里面的文字，文字按它排，行数就量少了。
        (collapsed || slide) && styles.clip,
        collapsed && { maxHeight: collapsedHeight + reserve },
        // 往上多留一截，裁切的上边不会碰到文字。
        reserve > 0 && { marginTop: -reserve, paddingTop: reserve },
        clip,
      ]}
    >
      <Animated.View
        ref={bodyView}
        testID="question-detail-text"
        collapsable={false}
        onLayout={checkPrepared}
        style={[styles.body, text]}
      >
        <ZhihuContent
          content={content}
          objectId={questionId}
          type="question"
          fontSizeScale={
            (QUESTION_DETAIL_TEXT_STYLE.fontSize * fontSizeScale) /
            RICH_CONTENT_BODY_FONT_SIZE
          }
          lineHeightScale={
            (QUESTION_DETAIL_TEXT_STYLE.lineHeight /
              QUESTION_DETAIL_TEXT_STYLE.fontSize) *
            lineHeightRatio
          }
          // 收起时看不见的图片和段落先不搭，点展开再补。
          progressive={startsCollapsed && 'leading'}
          pauseProgressiveTail={collapsed && !preparing}
          onLayoutReady={markReady}
          onFirstLines={reportLines}
          renderPlaceholder={(_phase, leading) =>
            leading?.length ? (
              <LeadingText
                paragraphs={leading}
                lineHeight={lineHeight}
                onLines={estimateLines}
              />
            ) : (
              <QuestionDetailSummary text={summary ?? ''} />
            )
          }
        />
      </Animated.View>
    </Animated.View>
  );
}
