import type { FeedItem } from '@/api/zhihu/feed';

/**
 * 屏幕外提前画好的距离（dp）。FlashList 默认 250，快速滑动时一屏只要 0.1 秒左右，
 * 来不及画就会整屏空白。再大会让每次滑动多画很多卡片：真机实测 1500 时掉帧明显增加。
 * 只用在首页：问题页的回答卡片画得更慢，加大后空白没有明显减少。
 */
export const FEED_DRAW_DISTANCE = 500;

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
