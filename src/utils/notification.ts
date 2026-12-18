import type { ZhihuNotificationItem } from '@/types/zhihu';
import { htmlToFilterText } from './feedRegex';
import { parseZhihuUrl } from './url';

const HTML_MARKUP = /<\/?[a-z][^>]*>|&(?:#\d+|#x[\da-f]+|[a-z]+);/i;

/** Comment notifications carry the comment's HTML; show only its visible text. */
function visibleText(value: string): string {
  return HTML_MARKUP.test(value) ? htmlToFilterText(value) : value;
}

export function getNotificationBody(item: ZhihuNotificationItem): string {
  const content = item.content;
  if (typeof content === 'string') return visibleText(content) || '新的动态';
  return (
    visibleText(
      content?.extend?.text ||
        content?.text ||
        content?.title ||
        content?.sub_text ||
        content?.target?.text ||
        content?.target?.title ||
        item.target?.content ||
        item.target?.text ||
        item.target?.title ||
        '',
    ) || '新的动态'
  );
}

/** The quoted target, unless the body already fell back to that same text. */
export function getNotificationQuote(
  item: ZhihuNotificationItem,
): string | null {
  const content = typeof item.content === 'object' ? item.content : undefined;
  const text = content?.target?.text;
  if (!text) return null;
  const quote = visibleText(text);
  return quote && quote !== getNotificationBody(item) ? quote : null;
}

export function getNotificationPath(
  item: ZhihuNotificationItem,
): string | null {
  const content = typeof item.content === 'object' ? item.content : undefined;
  const target = content?.target || item.target;
  for (const link of [target?.link, target?.url]) {
    const path = parseZhihuUrl(link || null);
    if (path) return path;
  }
  if (target?.id === undefined || target.id === null) return null;
  const type = target.type;
  if (type === 'member' || type === 'people') {
    return parseZhihuUrl(`/people/${target.id}`);
  }
  return parseZhihuUrl(`/${type}/${target.id}`);
}
