import type { FlashListRef } from '@shopify/flash-list';
import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react';
import type { ZhihuReadingPreviewItem } from '@/api/zhihu/nextRender';
import type { FilteredListItem } from '@/utils/feedFilter';

const ANCHOR_WINDOW_MS = 600;

interface Anchor {
  id: string;
  /** Which edge of the card stays put, and its distance from the viewport top. */
  edge: 'top' | 'bottom';
  viewportY: number;
  /** Height before collapsing; nothing moves until the card is shorter. */
  expandedHeight: number;
  until: number;
}

type PreviewListItem = FilteredListItem<ZhihuReadingPreviewItem>;
type PreviewList = Pick<
  FlashListRef<PreviewListItem>,
  | 'getLayout'
  | 'getFirstItemOffset'
  | 'getAbsoluteLastScrollOffset'
  | 'getWindowSize'
  | 'scrollToOffset'
> & { props: { data?: readonly PreviewListItem[] | null } };

/** FlashList layouts exclude its header and top padding; scroll offsets include both. */
function cardLayout(
  list: PreviewList,
  id: string,
): { top: number; height: number } | undefined {
  const index = list.props.data?.findIndex(
    (item) => 'type' in item && item.type === 'answer' && item.id === id,
  );
  if (index === undefined || index < 0) return undefined;
  const layout = list.getLayout(index);
  return (
    layout && {
      top: layout.y + list.getFirstItemOffset(),
      height: layout.height,
    }
  );
}

/**
 * 收起一条很长的回答时，让手指按下的地方不动，不再先滚回开头。
 *
 * 开头还在屏幕里：开头不动，下面的内容补上来。开头已经滑出去：卡片的末尾留在原处
 * （末尾还在屏幕下方时停在屏幕底边），正好接住悬浮操作栏的位置，下一篇紧跟在后面。
 * 位移和变矮在同一次布局里完成，中间不会先露出后面几篇。
 */
export function useAnswerPreviewCollapse({
  listRef,
  scope,
  viewOffset,
  bottomOffset,
}: {
  listRef: RefObject<PreviewList | null>;
  scope: string;
  /** Height covered by the header at the top of the viewport. */
  viewOffset: number;
  /** Height kept free at the bottom of the viewport. */
  bottomOffset: number;
}) {
  const anchor = useRef<Anchor | null>(null);
  const scrollY = useRef<number | null>(null);

  const cancel = useCallback(() => {
    anchor.current = null;
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a different list must never inherit an anchor.
  useLayoutEffect(() => {
    scrollY.current = null;
    return cancel;
  }, [scope, cancel]);

  const onCommitLayout = useCallback(() => {
    const current = anchor.current;
    const list = listRef.current;
    if (!current || !list) return;
    const card = cardLayout(list, current.id);
    if (Date.now() > current.until || !card) {
      anchor.current = null;
      return;
    }
    if (current.edge === 'bottom' && card.height >= current.expandedHeight)
      return;
    const viewportTop =
      current.edge === 'top'
        ? current.viewportY
        : Math.max(viewOffset, current.viewportY - card.height);
    const target = Math.max(0, card.top - viewportTop);
    if (
      Math.abs(
        (scrollY.current ?? list.getAbsoluteLastScrollOffset()) - target,
      ) > 1
    ) {
      scrollY.current = target;
      list.scrollToOffset({ offset: target, animated: false });
    }
  }, [listRef, viewOffset]);

  const collapse = useCallback(
    (id: string, applyCollapse: () => void) => {
      cancel();
      const list = listRef.current;
      const card = list && cardLayout(list, id);
      if (list && card) {
        const offset = scrollY.current ?? list.getAbsoluteLastScrollOffset();
        scrollY.current = offset;
        const top = card.top - offset;
        const startVisible = top >= viewOffset - 1;
        anchor.current = {
          id,
          edge: startVisible ? 'top' : 'bottom',
          viewportY: startVisible
            ? top
            : Math.min(
                top + card.height,
                list.getWindowSize().height - bottomOffset,
              ),
          expandedHeight: card.height,
          until: Date.now() + ANCHOR_WINDOW_MS,
        };
      }
      applyCollapse();
    },
    [bottomOffset, cancel, listRef, viewOffset],
  );

  const onScroll = useCallback((offset: number) => {
    // FlashList reconstructs its offset with the latest header height, even
    // when a header resize has not moved the native viewport.
    if (Number.isFinite(offset)) scrollY.current = offset;
  }, []);

  return { collapse, onScroll, cancel, onCommitLayout };
}
