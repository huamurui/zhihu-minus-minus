import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  isRichTextNativeAvailable,
  RICH_CONTENT_BODY_FONT_SIZE,
  withTextGaps,
  ZhihuContent,
} from '@/features/rich-content';
import { useSettingsStore } from '@/store/useSettingsStore';
import { htmlToFilterText } from '@/utils/feedRegex';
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
      numberOfLines={truncate ? COLLAPSED_LINES : undefined}
      style={QUESTION_DETAIL_TEXT_STYLE}
    >
      {displayed}
    </Text>
  );
}

/**
 * 问题描述。展开和收起是同一份正文，收起时只露出前几行，样式和位置都不变。
 * 富文本刚挂载时要先测量排版，这期间显示摘要，不出现灰色占位条。
 *
 * 正文以图片等开头、或只能用网页渲染时，不知道每行在哪里，收起时改用摘要。
 */
export function QuestionDetailContent({
  content,
  questionId,
  summary,
  collapsed = false,
}: {
  content: string;
  questionId: string;
  /** 排版测量期间、以及裁不出前几行时显示。 */
  summary?: string;
  /** 只露出前几行。 */
  collapsed?: boolean;
}) {
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const lineHeightScale = useSettingsStore((state) => state.lineHeightScale);
  const native =
    useSettingsStore((state) => state.richContentRenderer) === 'native-v2' &&
    isRichTextNativeAvailable();
  const { fontScale } = useWindowDimensions();
  // 中途改变分批方式会重新排版，所以只看刚挂载时。
  const [startsCollapsed] = useState(collapsed);
  const [measured, setMeasured] = useState<{
    content: string;
    bottoms: readonly number[];
  }>();
  const bottoms = measured?.content === content ? measured.bottoms : undefined;
  const reportLines = useCallback(
    (next: readonly number[]) => setMeasured({ content, bottoms: next }),
    [content],
  );
  if (collapsed && (!native || bottoms?.length === 0))
    return <QuestionDetailSummary text={summary ?? ''} />;
  const lineHeightRatio = lineHeightScale / THEMED_TEXT_BASE_LINE_HEIGHT_SCALE;
  const collapsedHeight =
    bottoms?.[Math.min(COLLAPSED_LINES, bottoms.length) - 1] ??
    COLLAPSED_LINES *
      QUESTION_DETAIL_TEXT_STYLE.lineHeight *
      fontSizeScale *
      lineHeightRatio *
      fontScale;
  return (
    <View
      testID="question-detail-body"
      collapsable={false}
      // 收起时整块用来点开，不让链接和选字接走点击。
      pointerEvents={collapsed ? 'none' : 'auto'}
      style={
        collapsed && { maxHeight: collapsedHeight, overflow: 'hidden' as const }
      }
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
        pauseProgressiveTail={collapsed}
        onFirstLines={reportLines}
        renderPlaceholder={
          summary === undefined
            ? undefined
            : () => <QuestionDetailSummary text={summary} />
        }
      />
    </View>
  );
}
