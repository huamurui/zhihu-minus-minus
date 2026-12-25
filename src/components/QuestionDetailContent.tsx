import { type ReactNode, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import {
  RICH_CONTENT_BODY_FONT_SIZE,
  withTextGaps,
  ZhihuContent,
} from '@/features/rich-content';
import { useSettingsStore } from '@/store/useSettingsStore';
import { htmlToFilterText } from '@/utils/feedRegex';
import { Text } from './Themed';

/** 纯文字描述不超过这么多行时直接全文显示，不再提供展开、收起。 */
export const QUESTION_DETAIL_AUTO_EXPAND_LINES = 5;

/** 图片、视频、表格、代码块、链接卡片排版后比纯文字高，按行数估不准。 */
const NON_TEXT_DETAIL = /<(?:img|figure|video|iframe|table|pre)\b|link-card/i;

/**
 * 判断问题描述是否短到无需折叠：用一段隐藏文字按摘要的字号和容器宽度排一次版，
 * 数出全文行数。`probe` 要放进描述所在的容器里，容器宽度变了会重新测量。
 * 测出结果之前 `isShort` 为 false，仍按可折叠显示。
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
  const isShort =
    Boolean(text) &&
    measured?.text === text &&
    measured.lines <= QUESTION_DETAIL_AUTO_EXPAND_LINES;
  const probe = useMemo(
    () =>
      text ? (
        <Text
          testID="question-detail-line-probe"
          style={[QUESTION_DETAIL_TEXT_STYLE, styles.probe]}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onTextLayout={({ nativeEvent }) => {
            const lines = nativeEvent.lines.length;
            setMeasured((previous) =>
              previous?.text === text && previous.lines === lines
                ? previous
                : { text, lines },
            );
          }}
        >
          {text}
        </Text>
      ) : null,
    [text],
  );
  return { isShort, probe };
}

const styles = StyleSheet.create({
  probe: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
});

/** The line-height setting `Themed.Text` treats as unscaled. */
const THEMED_TEXT_BASE_LINE_HEIGHT_SCALE = 1.5;

/**
 * 问题描述的字号与行高。收起时的摘要和展开后的富文本共用这一组数值，
 * 展开、收起之间字号不跳变。
 */
export const QUESTION_DETAIL_TEXT_STYLE = { fontSize: 14, lineHeight: 22 };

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
      numberOfLines={truncate ? 3 : undefined}
      style={QUESTION_DETAIL_TEXT_STYLE}
    >
      {displayed}
    </Text>
  );
}

/**
 * 展开后的问题描述：按收起时的字号行高缩放富文本正文。收起时的摘要经
 * `Themed.Text` 套用阅读设置的字号与行高倍数，这里同样套用，展开前后一致。
 * 富文本刚挂载时要先测量排版，这期间继续显示收起时的摘要，不出现灰色占位条。
 */
export function QuestionDetailContent({
  content,
  questionId,
  summary,
}: {
  content: string;
  questionId: string;
  /** 收起时显示的摘要，排版测量期间沿用。 */
  summary?: string;
}) {
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const lineHeightScale = useSettingsStore((state) => state.lineHeightScale);
  return (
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
        (lineHeightScale / THEMED_TEXT_BASE_LINE_HEIGHT_SCALE)
      }
      renderPlaceholder={
        summary === undefined
          ? undefined
          : () => <QuestionDetailSummary text={summary} />
      }
    />
  );
}
