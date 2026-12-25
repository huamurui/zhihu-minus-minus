import type { FeedItem } from '@/api/zhihu/feed';
import { htmlToFilterText } from './feedRegex';

const HTML_MARKUP = /<\/?[a-z][^<>]*>|&(?:[a-z][a-z\d]*|#\d+|#x[\da-f]+);/i;

/** Keep plain text spacing intact. Only list previews opt into folding lines. */
export function htmlToPlainText(
  value: string | null | undefined,
  { singleLine = false }: { singleLine?: boolean } = {},
): string {
  if (!value) return '';
  // 粘贴带进来的「对象占位」字符会画成写着 OBJ 的方框。
  const text = (
    HTML_MARKUP.test(value) ? htmlToFilterText(value) : value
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
