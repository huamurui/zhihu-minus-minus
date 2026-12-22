import type { FlashListRef } from '@shopify/flash-list';

type ScrollableList = Pick<
  FlashListRef<unknown>,
  | 'getLayout'
  | 'getFirstItemOffset'
  | 'getAbsoluteLastScrollOffset'
  | 'scrollToOffset'
>;

/**
 * 某一行的开头已经滑出屏幕上方时，滚回它的开头；还看得见就不动。
 * 用在收起很高的一行之前，否则内容变短后，读者会落到后面几行去。
 */
export function revealListItemTop(
  list: ScrollableList | null,
  index: number,
): void {
  const layout = index < 0 ? undefined : list?.getLayout(index);
  if (!list || !layout) return;
  const top = layout.y + list.getFirstItemOffset();
  if (list.getAbsoluteLastScrollOffset() > top) {
    list.scrollToOffset({ offset: top, animated: false });
  }
}
