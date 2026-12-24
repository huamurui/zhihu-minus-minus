import type { FlashListRef } from '@shopify/flash-list';
import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react';
import type { ZhihuReadingPreviewItem } from '@/api/zhihu/nextRender';
import { type CollapsePlan, planCollapse } from '@/utils/answerCollapsePlan';
import type { FilteredListItem } from '@/utils/feedFilter';
import { shortenListRow } from '@/utils/listRowHeight';

const ANCHOR_WINDOW_MS = 600;

interface Anchor {
  id: string;
  /** Distance from the viewport top to the start of this answer. */
  viewportTop: number;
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

export interface AnswerBodyMetrics {
  /** How much shorter the card is when collapsed. */
  clippedHeight: number;
  /** Where the text that stays ends, from the top of the card. */
  keptBottom: number;
}

export interface AnswerSlide {
  id: string;
  index: number;
  /** Everything after the kept text starts this far from its final place… */
  from: number;
  /** …and stops here; anything but 0 is already off the screen. */
  to: number;
  /** The list itself changed its offset by this much and glides along. */
  list?: number;
}

/** What the list can draw while an answer opens or closes. */
export interface AnswerPreviewMotion {
  /** Off when motion is unwanted: everything then lands at once. */
  animated: boolean;
  slide: (slide: AnswerSlide) => void;
  /** Softens the change of everything above `bottom`. */
  veil: (bottom: number) => void;
  stop: () => void;
}

/** FlashList layouts exclude its header and top padding; scroll offsets include both. */
function cardLayout(
  list: PreviewList,
  id: string,
): { index: number; top: number; height: number } | undefined {
  const index = list.props.data?.findIndex(
    (item) => 'type' in item && item.type === 'answer' && item.id === id,
  );
  if (index === undefined || index < 0) return undefined;
  const layout = list.getLayout(index);
  return (
    layout && {
      index,
      top: layout.y + list.getFirstItemOffset(),
      height: layout.height,
    }
  );
}

/**
 * 展开和收起一条很长的回答，点之前看得见、点之后还在的内容不动。
 *
 * 停在哪由 planCollapse 决定。高度和滚动位置在同一帧里改，不会先移动、再变矮；换好
 * 之前一直显示原来的内容，中间没有空白：
 * - 保留的正文看得见：它不动，后面的内容从屏幕底边升上来；
 * - 末尾看得见：操作行和下一篇不动，只换它们上面的正文；
 * - 都看不见：开头直接出现在标题栏下，后面的内容升上来。
 */
export function useAnswerPreviewCollapse({
  listRef,
  scope,
  viewOffset,
  bottomOffset,
  shiftBy,
  nudgeBy,
  motion,
}: {
  listRef: RefObject<PreviewList | null>;
  scope: string;
  /** Height covered by the header at the top of the viewport. */
  viewOffset: number;
  /** Height kept free at the bottom of the viewport. */
  bottomOffset: number;
  /**
   * Moves the list by `delta`, to `target`, in the same frame as the next
   * layout, which is `shrink` shorter. False when the list cannot do that.
   */
  shiftBy: (delta: number, shrink: number, target: number) => boolean;
  /** Moves the list a little, together with the next layout. */
  nudgeBy: (delta: number) => boolean;
  motion: AnswerPreviewMotion;
}) {
  const anchor = useRef<Anchor | null>(null);
  /** Where the list is, or will be once all moves so far have landed. */
  const scrollY = useRef<number | null>(null);
  /** Where the list last said it was, which can be some moves behind. */
  const reported = useRef<number | null>(null);
  const contentHeight = useRef(Number.POSITIVE_INFINITY);
  const coasting = useRef(false);
  /** A collapse that starts once the list has stopped. */
  const waiting = useRef<number | null>(null);
  const currentMotion = useRef(motion);
  currentMotion.current = motion;

  const position = useCallback((list: PreviewList) => {
    const current = anchor.current;
    const held = current !== null && Date.now() <= current.until;
    return (
      (held ? scrollY.current : reported.current) ??
      list.getAbsoluteLastScrollOffset()
    );
  }, []);

  /** Drop the position held for an answer and finish its motion. */
  const cancel = useCallback(() => {
    if (waiting.current !== null) cancelAnimationFrame(waiting.current);
    waiting.current = null;
    anchor.current = null;
    currentMotion.current.stop();
  }, []);

  /** The reader took over: stop holding the position. */
  const release = useCallback(() => {
    anchor.current = null;
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a different list must never inherit a collapse.
  useLayoutEffect(() => {
    scrollY.current = null;
    reported.current = null;
    contentHeight.current = Number.POSITIVE_INFINITY;
    coasting.current = false;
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
    const delta =
      target - (scrollY.current ?? list.getAbsoluteLastScrollOffset());
    if (Math.abs(delta) > 1) {
      scrollY.current = target;
      if (!nudgeBy(delta))
        list.scrollToOffset({ offset: target, animated: false });
    }
  }, [listRef, nudgeBy]);

  /**
   * FlashList keeps the first row on screen in place by itself when something
   * above it changes height. Its scroll event comes later: without this the
   * same distance would be corrected twice, onto a part nothing is drawn in.
   */
  const onListShift = useCallback((delta: number) => {
    if (scrollY.current !== null) scrollY.current += delta;
  }, []);

  const collapseNow = useCallback(
    (id: string, applyCollapse: () => void, metrics?: AnswerBodyMetrics) => {
      const list = listRef.current;
      const offset = list ? position(list) : 0;
      cancel();
      const card = list && cardLayout(list, id);
      if (!list || !card) {
        applyCollapse();
        return;
      }
      const top = card.top - offset;
      const screenBottom = list.getWindowSize().height;
      const clippedHeight = metrics?.clippedHeight ?? 0;
      const keptBottom = metrics?.keptBottom ?? 0;
      const plan: CollapsePlan = planCollapse({
        top,
        height: card.height,
        keptBottom,
        clippedHeight,
        viewTop: viewOffset,
        viewBottom: screenBottom - bottomOffset,
        screenBottom,
        offset,
        maxOffset: contentHeight.current - screenBottom,
      });
      const target = offset + plan.shift;
      applyCollapse();
      scrollY.current = target;
      if (Math.abs(plan.shift) > 1) {
        shortenListRow(list, card.index, clippedHeight);
        if (!shiftBy(plan.shift, clippedHeight, target))
          list.scrollToOffset({ offset: target, animated: false });
      }
      anchor.current = {
        id,
        viewportTop: card.top - target,
        until: Date.now() + ANCHOR_WINDOW_MS,
      };
      const { animated, slide, veil } = currentMotion.current;
      if (!animated) return;
      if (plan.anchor === 'end') veil(top + keptBottom + clippedHeight);
      else if (plan.slide > 0)
        slide({
          id,
          index: card.index,
          from: plan.slide,
          to: 0,
          // The text that stays glides too when the list cannot hold it.
          ...(plan.anchor === 'kept' && Math.abs(plan.shift) > 1
            ? { list: plan.shift }
            : {}),
        });
    },
    [bottomOffset, cancel, listRef, position, shiftBy, viewOffset],
  );

  const collapse = useCallback(
    (id: string, applyCollapse: () => void, metrics?: AnswerBodyMetrics) => {
      const list = listRef.current;
      if (!list || !coasting.current) {
        collapseNow(id, applyCollapse, metrics);
        return;
      }
      // Commands wait for the current work to end, and closing an answer is a
      // lot of work: stop the list by itself first, or it coasts on meanwhile.
      const offset = position(list);
      cancel();
      coasting.current = false;
      list.scrollToOffset({ offset, animated: false });
      waiting.current = requestAnimationFrame(() => {
        waiting.current = null;
        collapseNow(id, applyCollapse, metrics);
      });
    },
    [cancel, collapseNow, listRef, position],
  );

  const expand = useCallback(
    (id: string, applyExpand: () => void, metrics?: AnswerBodyMetrics) => {
      const list = listRef.current;
      const offset = list ? position(list) : 0;
      cancel();
      applyExpand();
      const card = list && cardLayout(list, id);
      if (!list || !card || !metrics || !currentMotion.current.animated) return;
      const travel = Math.min(
        metrics.clippedHeight,
        list.getWindowSize().height - (card.top - offset + metrics.keptBottom),
      );
      if (travel > 0)
        currentMotion.current.slide({
          id,
          index: card.index,
          from: -metrics.clippedHeight,
          to: travel - metrics.clippedHeight,
        });
    },
    [cancel, listRef, position],
  );

  const onScroll = useCallback((offset: number, height?: number) => {
    // FlashList reconstructs its offset with the latest header height, even
    // when a header resize has not moved the native viewport.
    if (Number.isFinite(offset)) {
      reported.current = offset;
      // While an answer is held, only our own moves and the list's count: an
      // event sent before the latest of them would have it made again.
      const current = anchor.current;
      if (!current || Date.now() > current.until) scrollY.current = offset;
    }
    if (height !== undefined && Number.isFinite(height))
      contentHeight.current = height;
  }, []);

  const onMomentum = useCallback((moving: boolean) => {
    coasting.current = moving;
  }, []);

  return {
    collapse,
    expand,
    onScroll,
    onMomentum,
    cancel,
    release,
    onCommitLayout,
    onListShift,
  };
}
