import type { FlashListRef } from '@shopify/flash-list';
import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react';
import type { ZhihuReadingPreviewItem } from '@/api/zhihu/nextRender';
import type { FilteredListItem } from '@/utils/feedFilter';

const ANCHOR_WINDOW_MS = 600;
/** The jump normally reports its position within a frame or two. */
const JUMP_TIMEOUT_MS = 120;

interface Anchor {
  id: string;
  /** Distance from the viewport top to the start of this answer. */
  viewportTop: number;
  until: number;
}

interface PendingCollapse {
  target: number;
  apply: () => void;
  timer: ReturnType<typeof setTimeout>;
  frame?: number;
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
 * 收起一条很长的回答时一次到位，不先滚回开头，手指按下的地方也不动。
 *
 * 开头还在屏幕里：开头不动，下面的内容补上来。开头已经滑出去：卡片末尾留在原处
 * （末尾还在屏幕下方时停在屏幕底边），正好接住悬浮操作栏，下一篇紧跟在后面。
 *
 * 位置要先挪、再变矮。列表已经回收了上面的卡片，先变矮会露出一整屏空白；先把开头
 * 挪到最终的位置，正文还在，随后只有下半部分变化。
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
  const pending = useRef<PendingCollapse | null>(null);
  const scrollY = useRef<number | null>(null);

  const takePending = useCallback(() => {
    const current = pending.current;
    pending.current = null;
    if (current) {
      clearTimeout(current.timer);
      if (current.frame !== undefined) cancelAnimationFrame(current.frame);
    }
    return current;
  }, []);

  /** Drop everything, including a collapse that has not been applied yet. */
  const cancel = useCallback(() => {
    anchor.current = null;
    takePending();
  }, [takePending]);

  /** The reader took over: finish the collapse, but stop holding the position. */
  const release = useCallback(() => {
    anchor.current = null;
    takePending()?.apply();
  }, [takePending]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a different list must never inherit a collapse.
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
    const target = Math.max(0, card.top - current.viewportTop);
    if (
      Math.abs(
        (scrollY.current ?? list.getAbsoluteLastScrollOffset()) - target,
      ) > 1
    ) {
      scrollY.current = target;
      if (pending.current) pending.current.target = target;
      list.scrollToOffset({ offset: target, animated: false });
    }
  }, [listRef]);

  const collapse = useCallback(
    (id: string, applyCollapse: () => void, clippedHeight?: number) => {
      cancel();
      const list = listRef.current;
      const card = list && cardLayout(list, id);
      if (!list || !card) {
        applyCollapse();
        return;
      }
      const offset = scrollY.current ?? list.getAbsoluteLastScrollOffset();
      scrollY.current = offset;
      let viewportTop = card.top - offset;
      if (viewportTop < viewOffset - 1) {
        const bottom = Math.min(
          viewportTop + card.height,
          list.getWindowSize().height - bottomOffset,
        );
        viewportTop = clippedHeight
          ? Math.max(viewOffset, bottom - (card.height - clippedHeight))
          : viewOffset;
      }
      const target = Math.max(0, card.top - viewportTop);
      anchor.current = {
        id,
        viewportTop: card.top - target,
        until: Date.now() + ANCHOR_WINDOW_MS,
      };
      if (Math.abs(target - offset) <= 1) {
        applyCollapse();
        return;
      }
      const finish = () => takePending()?.apply();
      pending.current = {
        target,
        apply: applyCollapse,
        timer: setTimeout(finish, JUMP_TIMEOUT_MS),
      };
      list.scrollToOffset({ offset: target, animated: false });
    },
    [bottomOffset, cancel, listRef, takePending, viewOffset],
  );

  const onScroll = useCallback(
    (offset: number) => {
      // FlashList reconstructs its offset with the latest header height, even
      // when a header resize has not moved the native viewport.
      if (Number.isFinite(offset)) scrollY.current = offset;
      const current = pending.current;
      if (
        !current ||
        current.frame !== undefined ||
        Math.abs(offset - current.target) > 1
      )
        return;
      // Let the cards around the new position draw before the height changes.
      current.frame = requestAnimationFrame(() => takePending()?.apply());
    },
    [takePending],
  );

  return { collapse, onScroll, cancel, release, onCommitLayout };
}
