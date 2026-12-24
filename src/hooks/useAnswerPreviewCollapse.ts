import type { FlashListRef } from '@shopify/flash-list';
import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react';
import type { ZhihuReadingPreviewItem } from '@/api/zhihu/nextRender';
import { type CollapsePlan, planCollapse } from '@/utils/answerCollapsePlan';
import type { FilteredListItem } from '@/utils/feedFilter';

const ANCHOR_WINDOW_MS = 600;
/** The list normally reports its new position within a frame or two. */
const SETTLE_TIMEOUT_MS = 250;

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
  /** Off for reduced motion: everything then lands at once. */
  animated: boolean;
  slide: (slide: AnswerSlide) => void;
  /** Hides the list above `bottom`, then calls back. */
  cover: (bottom: number, ready: () => void) => void;
  reveal: () => void;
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
 * 停在哪由 planCollapse 决定。高度和滚动位置在同一帧里改，不会先移动、再变矮：
 * - 保留的正文看得见：它不动，后面的内容从屏幕底边升上来；
 * - 保留的正文看不见：先遮住要换掉的部分，换好、列表画完再露出来。
 */
export function useAnswerPreviewCollapse({
  listRef,
  scope,
  viewOffset,
  bottomOffset,
  shiftBy,
  motion,
}: {
  listRef: RefObject<PreviewList | null>;
  scope: string;
  /** Height covered by the header at the top of the viewport. */
  viewOffset: number;
  /** Height kept free at the bottom of the viewport. */
  bottomOffset: number;
  /**
   * Moves the scroll position in the same frame as the next layout; `shrink`
   * is how much shorter that layout is. False when the list cannot do that.
   */
  shiftBy: (delta: number, shrink: number) => boolean;
  motion: AnswerPreviewMotion;
}) {
  const anchor = useRef<Anchor | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const settling = useRef<{
    target: number;
    timer: ReturnType<typeof setTimeout>;
    frame?: number;
  } | null>(null);
  const scrollY = useRef<number | null>(null);
  const contentHeight = useRef(Number.POSITIVE_INFINITY);
  const coasting = useRef(false);
  const currentMotion = useRef(motion);
  currentMotion.current = motion;

  const takeSettling = useCallback(() => {
    const current = settling.current;
    settling.current = null;
    if (current) {
      clearTimeout(current.timer);
      if (current.frame !== undefined) cancelAnimationFrame(current.frame);
    }
    return current;
  }, []);

  /** Drop everything, including a collapse that has not been applied yet. */
  const cancel = useCallback(() => {
    anchor.current = null;
    pending.current = null;
    takeSettling();
    currentMotion.current.stop();
  }, [takeSettling]);

  const applyPending = useCallback(() => {
    const apply = pending.current;
    pending.current = null;
    if (!apply) return;
    apply();
    const reveal = () => {
      if (takeSettling()) currentMotion.current.reveal();
    };
    settling.current = {
      target: scrollY.current ?? 0,
      timer: setTimeout(reveal, SETTLE_TIMEOUT_MS),
    };
  }, [takeSettling]);

  /** The reader took over: finish the collapse, but stop holding the position. */
  const release = useCallback(() => {
    applyPending();
    anchor.current = null;
  }, [applyPending]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a different list must never inherit a collapse.
  useLayoutEffect(() => {
    scrollY.current = null;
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
    if (
      Math.abs(
        (scrollY.current ?? list.getAbsoluteLastScrollOffset()) - target,
      ) > 1
    ) {
      scrollY.current = target;
      if (settling.current) settling.current.target = target;
      list.scrollToOffset({ offset: target, animated: false });
    }
  }, [listRef]);

  const collapse = useCallback(
    (id: string, applyCollapse: () => void, metrics?: AnswerBodyMetrics) => {
      cancel();
      const list = listRef.current;
      const card = list && cardLayout(list, id);
      if (!list || !card) {
        applyCollapse();
        return;
      }
      const offset = scrollY.current ?? list.getAbsoluteLastScrollOffset();
      if (coasting.current) {
        coasting.current = false;
        list.scrollToOffset({ offset, animated: false });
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
      const apply = () => {
        applyCollapse();
        scrollY.current = target;
        if (Math.abs(plan.shift) > 1 && !shiftBy(plan.shift, clippedHeight))
          list.scrollToOffset({ offset: target, animated: false });
        anchor.current = {
          id,
          viewportTop: card.top - target,
          until: Date.now() + ANCHOR_WINDOW_MS,
        };
      };
      const { animated, slide, cover } = currentMotion.current;
      if (!animated) {
        apply();
        return;
      }
      if (plan.anchor === 'kept') {
        apply();
        if (plan.slide > 0)
          slide({
            id,
            index: card.index,
            from: plan.slide,
            to: 0,
            ...(Math.abs(plan.shift) > 1 ? { list: plan.shift } : {}),
          });
        return;
      }
      pending.current = apply;
      cover(
        plan.anchor === 'end' ? top + keptBottom + clippedHeight : screenBottom,
        () => {
          if (pending.current === apply) applyPending();
        },
      );
    },
    [applyPending, bottomOffset, cancel, listRef, shiftBy, viewOffset],
  );

  const expand = useCallback(
    (id: string, applyExpand: () => void, metrics?: AnswerBodyMetrics) => {
      cancel();
      applyExpand();
      const list = listRef.current;
      const card = list && cardLayout(list, id);
      if (!list || !card || !metrics || !currentMotion.current.animated) return;
      const offset = scrollY.current ?? list.getAbsoluteLastScrollOffset();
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
    [cancel, listRef],
  );

  const onScroll = useCallback(
    (offset: number, height?: number) => {
      // FlashList reconstructs its offset with the latest header height, even
      // when a header resize has not moved the native viewport.
      if (Number.isFinite(offset)) scrollY.current = offset;
      if (height !== undefined && Number.isFinite(height))
        contentHeight.current = height;
      const current = settling.current;
      if (
        !current ||
        current.frame !== undefined ||
        Math.abs(offset - current.target) > 1
      )
        return;
      // Let the cards around the new position draw before showing them.
      current.frame = requestAnimationFrame(() => {
        current.frame = requestAnimationFrame(() => {
          if (settling.current !== current) return;
          takeSettling();
          currentMotion.current.reveal();
        });
      });
    },
    [takeSettling],
  );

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
  };
}
