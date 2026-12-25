import type { FeedItem } from '@/api/zhihu/feed';
import { htmlToFilterText } from './feedRegex';

/**
 * 接口正文里会出现的标签。别的「<字母」是用户写的字，例如 vector<int>、a<b，
 * 当成标签解析会丢掉它，没有配对的「>」时连后面的文字也一起丢。
 */
const TAG_NAMES =
  'a|abbr|b|big|blockquote|br|cite|code|del|details|div|em|figcaption|figure|font|h[1-6]|hr|i|iframe|img|ins|kbd|li|mark|noscript|ol|p|picture|pre|q|s|script|section|small|source|span|strike|strong|style|sub|summary|sup|svg|table|tbody|td|tfoot|th|thead|tr|tt|u|ul|video|wbr';
// 标签名后面直接结束，或者跟着属性；摘要可能在属性中间被截断。
const TAG = `/?(?:${TAG_NAMES})(?:\\s*/?>|\\s+hidden\\s*>|\\s[^<>=]*=[^<>]*(?:>|$))`;
const HTML_MARKUP = new RegExp(
  `<${TAG}|&(?:[a-z][a-z\\d]*|#\\d+|#x[\\da-f]+);`,
  'i',
);
const WRITTEN_BRACKET = new RegExp(`<(?!!--|${TAG})`, 'gi');

/** Keep plain text spacing intact. Only list previews opt into folding lines. */
export function htmlToPlainText(
  value: string | null | undefined,
  { singleLine = false }: { singleLine?: boolean } = {},
): string {
  if (!value) return '';
  // 粘贴带进来的「对象占位」字符会画成写着 OBJ 的方框。
  const text = (
    HTML_MARKUP.test(value)
      ? htmlToFilterText(value.replace(WRITTEN_BRACKET, '&lt;'))
      : value
  ).replaceAll('\uFFFC', '');
  return singleLine ? text.replace(/[\r\n]+/g, ' ') : text;
}

/** Preserve pre-decoded excerpts and React nodes with search highlights. */
export function getFeedExcerptText(
  item: Pick<FeedItem, 'excerpt' | 'excerptIsPlainText'>,
  options?: { singleLine?: boolean },
) {
  return typeof item.excerpt === 'string' && !item.excerptIsPlainText
    ? htmlToPlainText(item.excerpt, options)
    : item.excerpt;
}

/** Keep raw and encoded search emphasis through one HTML pass. Odd parts are matches. */
export function splitHighlightedText(value: string): string[] {
  const text = value.replace(/<em>(.*?)<\/em>/gis, '&lt;em&gt;$1&lt;/em&gt;');
  return htmlToPlainText(text, { singleLine: true }).split(/<em>(.*?)<\/em>/gs);
}
