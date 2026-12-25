import type { ReactNode } from 'react';
import type { ZhihuContentSegment, ZhihuSegmentInfo } from '@/types/zhihu';
import type { ZhihuDocument } from './document';
import type { RichContentVariant } from './imagePolicy';

/** 单个正文的对象类型；查询 key 使用 queryPolicy 中的复数类型。 */
export type RichContentObjectType = 'answer' | 'article' | 'pin' | 'question';

/** 用户可选择的正文后端；单个正文可通过 renderer 显式覆盖设置。 */
export type RichContentRenderer = 'webview' | 'native-v2';

/** Observable native layout waits; parsing/compilation run synchronously. */
export type RichContentLoadingPhase =
  | 'container-layout'
  | 'text-layout'
  | 'content-layout';

/** Layout-only experiments; source text and persistent settings stay intact. */
export interface RichContentTypographyOptions {
  justify?: boolean;
  integerMeasure?: boolean;
  autoSpacing?: boolean;
  trimPunctuation?: boolean;
  lineBreak?: 'auto' | 'strict';
}

/** One of the paragraphs a body opens with, for a placeholder that matches it. */
export interface RichContentLeadingParagraph {
  readonly text: string;
  readonly marginTop: number;
  readonly marginBottom: number;
  /** Set for a blank line, which can be lower than a line of text. */
  readonly blankHeight?: number;
}

export interface ZhihuContentProps {
  /** 回答、文章和问题等接口返回的 HTML，尚未规范化为 ZhihuDocument。 */
  content?: string;
  /** 想法接口返回的分段结构，与收藏、Feed 共用领域类型。 */
  contentArray?: readonly ZhihuContentSegment[];
  /** 已规范化的正文；与 HTML 共用后端选择、排版及交互。 */
  document?: ZhihuDocument;
  segmentInfos?: readonly ZhihuSegmentInfo[];
  /** 卡片值可能是 JSON 字符串或对象，必须在使用时验证字段。 */
  linkCardInfo?: Readonly<Record<string, unknown>>;
  objectId: string;
  type: RichContentObjectType;
  onRefresh?: () => void;
  renderer?: RichContentRenderer;
  /** Keep a preview visible or describe the current native layout wait. */
  renderPlaceholder?: (
    phase: RichContentLoadingPhase,
    leading?: readonly RichContentLeadingParagraph[],
  ) => ReactNode;
  /**
   * Allow long detail bodies to reveal a measured prefix before the full layout.
   * 'leading' does so for any length and mounts only the first part (a stretch
   * of text, or an image) until `pauseProgressiveTail` is lifted.
   */
  progressive?: boolean | 'leading';
  /** Unfocused neighboring answers can prepare their first batch and defer the rest. */
  pauseProgressiveTail?: boolean;
  /** Read immediately before each tail batch. Hosts stop expanding after the first reader interaction. */
  canExpandProgressiveTail?: () => boolean;
  /** The first batch is visible and usable. */
  onFirstContentLayout?: () => void;
  /** All blocks of the current body have completed initial layout. */
  onLayoutReady?: () => void;
  /**
   * 选字操作卡片显示或收起时通知宿主。卡片占用底部操作栏的位置，
   * 宿主据此在选字期间隐藏操作栏。
   */
  onSelectionActionsChange?: (visible: boolean) => void;
  /**
   * 正文开头前几行（最多 5 行）的底边，不含段后间距，供宿主按整行裁剪。每次重新
   * 排版后再报；正文不是以文字开头、或安装包里的原生模块不支持时给空数组。
   * 只有原生渲染会报。
   */
  onFirstLines?: (bottoms: readonly number[]) => void;
  /** Exact inner width already known by the host; native layout still verifies it. */
  initialContentWidth?: number;
  /**
   * 第一块（文字或图片）一挂上就显示，不等 JS 收到高度，也不显示占位。原生文字挂上时
   * 已经排好版，等的只是高度；后面的内容仍等前面的高度确定后再出现。
   */
  showFirstBlockAtOnce?: boolean;
  /** Per-surface overrides used by the development comparison page. */
  fontSizeScale?: number;
  lineHeightScale?: number;
  typographyOptions?: RichContentTypographyOptions;
  /** 优先使用原生文字排版；缺少模块时仍回退 WebView。 */
  useNative?: boolean;
  selectable?: boolean;
  /** 正文让出双击选词，供宿主双击动作使用；仍可长按选字。 */
  suppressDoubleTapSelection?: boolean;
  variant?: RichContentVariant;
}

export interface LinkCardProps {
  url: string;
  title?: string;
  image?: string;
  /** 知乎原始卡片元数据，不能直接视为规范化后的展示结构。 */
  cardInfo?: unknown;
  onPress: (url: string) => void;
  surfaceColor: string;
  colorScheme: 'light' | 'dark';
}
