import type { FlashListRef } from '@shopify/flash-list';

type ScrollableList = Pick<
  FlashListRef<unknown>,
  'getFirstItemOffset' | 'scrollToIndex' | 'scrollToOffset'
> & { props: { data?: readonly unknown[] | null } };

/**
 * 用动画把列表滚到最顶上。
 *
 * 不能直接用 `scrollToOffset({ offset: 0, animated: true })`：途中上面的卡片一旦
 * 改变高度，FlashList 会修正滚动位置来保持当前内容不动，Android 执行这个修正时会
 * 取消正在进行的滚动动画，页面就停在半路。`scrollToIndex` 滚动期间会暂停修正，
 * 还会先量好顶部附近的卡片，再从不远处滚过去。
 */
export function scrollListToTop(list: ScrollableList | null | undefined) {
  if (!list) return;
  if (!list.props.data?.length) {
    list.scrollToOffset({ offset: 0, animated: true });
    return;
  }
  void list.scrollToIndex({
    index: 0,
    animated: true,
    // 第一项前面还有列表头和顶部留白，要一起露出来。
    viewOffset: -list.getFirstItemOffset(),
  });
}
