import type { FeedItem } from '@/api/zhihu/feed';

/**
 * FlashList 只在同一类之间回收卡片。想法、提问和普通图文的内部结构不同，
 * 混在一起回收时要拆掉重建子节点；分类太细又会减少可复用的卡片。
 */
export function getFeedCardLayoutType(
  item: Pick<FeedItem, 'type' | 'image'>,
): string {
  const kind =
    item.type === 'pins' || item.type === 'questions' ? item.type : 'text';
  return item.image ? `${kind}-image` : kind;
}
