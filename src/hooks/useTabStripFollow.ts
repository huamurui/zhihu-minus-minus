import { useMemo, useRef } from 'react';
import type Animated from 'react-native-reanimated';
import {
  type SharedValue,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import {
  followTabs,
  getTabRestOffset,
  type TabAnchor,
  type TabStrip,
} from '@/utils/tabFollow';

/** 小于这个距离不值得滚，单位 dp。 */
const MIN_MOVE = 0.1;

/**
 * 标签一屏放不下时，让标签栏跟着下面的页面一起滚，规则见 getTabRestOffset。
 * `progress` 是下面滑到第几页，带小数。返回的 `scrollRef`、`onScroll` 交给
 * `Animated.ScrollView`，宽度由页面量好后告诉它。
 */
export function useTabStripFollow(
  progress: SharedValue<number>,
  count: number,
) {
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const strip = useSharedValue<TabStrip | null>(null);
  const offset = useSharedValue(0);
  const anchor = useSharedValue<TabAnchor>({ page: 0, offset: 0 });

  const measured = useRef({
    viewport: 0,
    content: 0,
    tabs: [] as { x: number; width: number }[],
  });
  const countRef = useRef(count);
  countRef.current = count;
  const measure = useMemo(() => {
    const publish = () => {
      const { viewport, content, tabs } = measured.current;
      const known = tabs.slice(0, countRef.current);
      // 有标签还没量到时位置都不可靠，等齐了再动。
      if (viewport <= 0 || content <= 0) return;
      if (known.filter(Boolean).length < countRef.current) return;
      strip.value = { viewport, content, tabs: known };
    };
    return {
      setViewportWidth: (width: number) => {
        if (measured.current.viewport === width) return;
        measured.current.viewport = width;
        publish();
      },
      setContentWidth: (width: number) => {
        if (measured.current.content === width) return;
        measured.current.content = width;
        publish();
      },
      setTabLayout: (index: number, x: number, width: number) => {
        const previous = measured.current.tabs[index];
        if (previous?.x === x && previous.width === width) return;
        measured.current.tabs[index] = { x, width };
        publish();
      },
    };
  }, [strip]);

  const moveTo = (x: number) => {
    'worklet';
    if (Math.abs(x - offset.value) < MIN_MOVE) return;
    offset.value = x;
    scrollTo(scrollRef, x, 0, false);
  };

  // 旋转屏幕、改字号、数量加载出来，都会让标签换位置。
  useAnimatedReaction(
    () => strip.value,
    (current) => {
      if (!current) return;
      const page = Math.max(
        0,
        Math.min(Math.round(progress.value), current.tabs.length - 1),
      );
      const rest = getTabRestOffset(offset.value, page, current);
      anchor.value = { page, offset: rest };
      moveTo(rest);
    },
  );

  useAnimatedReaction(
    () => progress.value,
    (position, before) => {
      if (!strip.value || before === null || position === before) return;
      // 从停着的地方开始翻页：标签栏可能被手拨过，以现在的位置为准。
      if (Number.isInteger(before)) {
        anchor.value = { page: before, offset: offset.value };
      }
      const next = followTabs(anchor.value, position, strip.value);
      anchor.value = next.anchor;
      moveTo(next.offset);
    },
  );

  const onScroll = useAnimatedScrollHandler((event) => {
    offset.value = event.contentOffset.x;
  });

  return { scrollRef, onScroll, ...measure };
}
