import type {
  ZhihuNotificationActor,
  ZhihuNotificationItem,
} from '@/types/zhihu';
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

const MAX_LISTED_ACTORS = 5;

/** The server merges people into one item: it lists a few and counts them all. */
export function getNotificationNames(
  item: ZhihuNotificationItem,
): string | null {
  const actors = getNotificationActors(item);
  const names = actors.flatMap((actor) => (actor.name ? [actor.name] : []));
  if (names.length === 0) return null;
  // A shorter list already names everyone, so a larger count is not people.
  const total =
    actors.length < MAX_LISTED_ACTORS
      ? actors.length
      : Math.max(item.merge_count ?? 0, actors.length);
  const shown = names.slice(0, 2);
  const text = shown.join('、');
  return total > shown.length ? `${text} 等 ${total} 人` : text;
}

export function getNotificationActors(
  item: ZhihuNotificationItem,
): ZhihuNotificationActor[] {
  const content = typeof item.content === 'object' ? item.content : undefined;
  return (content?.actors?.length ? content.actors : item.actors) ?? [];
}

export type NotificationKind =
  | 'vote'
  | 'like'
  | 'comment'
  | 'follow'
  | 'invite'
  | 'system';

export function getNotificationKind(
  item: ZhihuNotificationItem,
): NotificationKind {
  const verb = (typeof item.content === 'object' && item.content?.verb) || '';
  const type = item.type || '';
  if (verb.includes('赞同') || type.includes('VOTE_UP')) return 'vote';
  if (verb.includes('喜欢')) return 'like';
  if (
    verb.includes('评论') ||
    verb.includes('回复') ||
    type.includes('COMMENT')
  ) {
    return 'comment';
  }
  if (verb.includes('关注') || type === 'FOLLOW_USER') return 'follow';
  if (verb.includes('邀请') || type.includes('INVITE')) return 'invite';
  return 'system';
}

export type NotificationRow =
  | { type: 'header'; title: string }
  | {
      type: 'item';
      item: ZhihuNotificationItem;
      /** Whether this row is the top or bottom edge of its card. */
      first: boolean;
      last: boolean;
    };

/** 今天 / 更早, each as one card. A lone 更早 needs no heading. */
export function groupNotifications(
  items: readonly ZhihuNotificationItem[],
  now = Date.now(),
): NotificationRow[] {
  const midnight = new Date(now).setHours(0, 0, 0, 0) / 1000;
  const rows = (group: ZhihuNotificationItem[]) =>
    group.map((item, index) => ({
      type: 'item' as const,
      item,
      first: index === 0,
      last: index === group.length - 1,
    }));
  const today = rows(items.filter((item) => item.create_time >= midnight));
  const earlier = rows(items.filter((item) => !(item.create_time >= midnight)));
  if (today.length === 0) return earlier;
  return [
    { type: 'header', title: '今天' },
    ...today,
    ...(earlier.length > 0
      ? [{ type: 'header' as const, title: '更早' }, ...earlier]
      : []),
  ];
}

const STICKER_LABEL = /\[[^[\]\s]+\]/g;

/** Whether the picture table is worth loading for this item. */
export function hasStickerLabel(item: ZhihuNotificationItem): boolean {
  const text = getNotificationBody(item) + (getNotificationQuote(item) ?? '');
  return text.search(STICKER_LABEL) >= 0;
}

export type StickerPart = { offset: number; text: string; url?: string };

/** Split `[捂脸]`-style labels that have a picture; others remain text. */
export function splitStickers(
  text: string,
  stickers: Readonly<Record<string, string>> | undefined,
): StickerPart[] {
  const parts: StickerPart[] = [];
  let start = 0;
  for (const match of text.matchAll(STICKER_LABEL)) {
    const url = stickers?.[match[0]];
    if (!url) continue;
    if (match.index > start) {
      parts.push({ offset: start, text: text.slice(start, match.index) });
    }
    parts.push({ offset: match.index, text: match[0], url });
    start = match.index + match[0].length;
  }
  if (start < text.length)
    parts.push({ offset: start, text: text.slice(start) });
  return parts;
}
