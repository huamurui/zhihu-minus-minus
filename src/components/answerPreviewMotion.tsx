import {
  Children,
  createContext,
  isValidElement,
  type ReactNode,
  type Ref,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  PixelRatio,
  ScrollView,
  type ScrollViewInstance,
  type ScrollViewProps,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { useRuntimeThemeColors } from '@/components/Themed';
import { type CollapseSlide, CollapseSlideView } from '@/features/rich-content';
import type {
  AnswerPreviewMotion,
  AnswerSlide,
} from '@/hooks/useAnswerPreviewCollapse';
import { useSettingsStore } from '@/store/useSettingsStore';

const SLIDE_MS = 240;
const VEIL_MS = 180;
/** Never opaque: the new text shows from the first frame. */
const VEIL_OPACITY = 0.6;

type ActiveSlide = Pick<AnswerSlide, 'id' | 'index' | 'list'> & CollapseSlide;

interface ActiveVeil {
  bottom: number;
  opacity: Animated.Value;
}

const AnswerSlideContext = createContext<ActiveSlide | null>(null);

/** The slide of this answer's own card, if it is the one opening or closing. */
export function useAnswerSlide(id: string): CollapseSlide | null {
  const slide = useContext(AnswerSlideContext);
  return slide?.id === id ? slide : null;
}

/** One list row; those after the answer glide to their new place. */
export function AnswerSlideRow({
  index,
  children,
}: {
  index: number;
  children: ReactNode;
}) {
  const slide = useContext(AnswerSlideContext);
  return (
    <CollapseSlideView
      testID={`answer-slide-row:${index}`}
      slide={slide && index > slide.index ? slide : null}
    >
      {children}
    </CollapseSlideView>
  );
}

/** Draws the card surface down to where its tail currently is. */
export function AnswerSlideSurface({
  slide,
  surface,
}: {
  slide: CollapseSlide;
  surface: ViewStyle;
}) {
  const { from, progress } = slide;
  const reserve = Math.max(0, from);
  // Lives for one slide only, so nothing is left over from an earlier one.
  const offset = useMemo(() => Animated.add(progress, from), [from, progress]);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.surface,
        {
          bottom: -reserve,
          borderTopLeftRadius: surface.borderRadius,
          borderTopRightRadius: surface.borderRadius,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.fill,
          surface,
          {
            top: -reserve,
            bottom: reserve,
            marginBottom: 0,
            transform: [{ translateY: offset }],
          },
        ]}
      />
    </View>
  );
}

interface ScrollAnchor {
  scrollBy: (offset: number) => void;
}

/**
 * FlashList 靠一个看不见的锚点改滚动位置：锚点和新的高度在同一次提交里生效，所以
 * 画面不会先跳一下。它没有对外开放，这里从滚动容器的子节点里取。
 */
function findScrollAnchor(
  children: ReactNode,
): RefObject<ScrollAnchor | null> | null {
  for (const child of Children.toArray(children)) {
    if (
      isValidElement<{ scrollAnchorRef?: RefObject<ScrollAnchor | null> }>(
        child,
      ) &&
      child.props.scrollAnchorRef
    )
      return child.props.scrollAnchorRef;
  }
  return null;
}

/** 与 FlashList 的锚点相同，给没有开启「保持可见位置」的列表用。 */
function ListScrollAnchor({ ref }: { ref: Ref<ScrollAnchor> }) {
  const [top, setTop] = useState(1_000_000);
  useImperativeHandle(
    ref,
    () => ({ scrollBy: (offset) => setTop((previous) => previous + offset) }),
    [],
  );
  return <View testID="list-scroll-anchor" style={[styles.anchor, { top }]} />;
}

const KEEP_ANCHOR = { minIndexForVisible: 0 };

/** 列表现在滚到哪里、最多能滚到哪里。 */
export interface ListViewport {
  offset: number;
  maxOffset: number;
  height: number;
}

function scrolledTo(
  event: NativeSyntheticEvent<NativeScrollEvent>,
  y: number,
): NativeSyntheticEvent<NativeScrollEvent> {
  const { nativeEvent } = event;
  return {
    ...event,
    nativeEvent: {
      ...nativeEvent,
      contentOffset: { ...nativeEvent.contentOffset, y },
    },
  };
}

function useReduceMotion(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled?.()
      ?.then?.((value) => {
        if (mounted) setEnabled(Boolean(value));
      })
      ?.catch?.(() => undefined);
    const subscription = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (value) => setEnabled(Boolean(value)),
    );
    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);
  return enabled;
}

/** 回答展开和收起时的画面：后面的内容滑动，或者换掉的正文淡入。 */
export function useAnswerPreviewMotion() {
  const performanceMode = useSettingsStore((state) => state.performanceMode);
  const reduceMotion = useReduceMotion();
  const animated = !performanceMode && !reduceMotion;

  const [slide, setSlide] = useState<ActiveSlide | null>(null);
  const [veil, setVeil] = useState<ActiveVeil | null>(null);
  const [extraBottom, setExtraBottom] = useState(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorRef = useRef<RefObject<ScrollAnchor | null> | null>(null);
  /** The anchor in use, and how to move it without being told about it. */
  const anchor = useRef<{
    handle: ScrollAnchor;
    move: ScrollAnchor['scrollBy'];
  } | null>(null);
  /** Told whenever the list moves by itself to keep a row in place. */
  const listShift = useRef<((delta: number) => void) | null>(null);
  const ownAnchor = useRef<ScrollAnchor | null>(null);
  const scrollHandler = useRef<ScrollViewProps['onScroll']>(undefined);
  /** The list was just moved and has not reported its new position yet. */
  const moved = useRef<{ from: number; to: number } | null>(null);
  /** Set while the list is told a position it has yet to reach. */
  const announcing = useRef(false);
  const lastScroll = useRef<NativeSyntheticEvent<NativeScrollEvent> | null>(
    null,
  );

  // Runs after the list below it has mounted, so its anchor is there.
  useLayoutEffect(() => {
    const handle = anchorRef.current?.current ?? null;
    if (handle === (anchor.current?.handle ?? null)) return;
    if (!handle) {
      anchor.current = null;
      return;
    }
    const move = handle.scrollBy;
    anchor.current = { handle, move };
    handle.scrollBy = (offset) => {
      move(offset);
      if (moved.current) moved.current.to += offset;
      listShift.current?.(offset);
    };
  });

  const dropExtraBottom = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setExtraBottom(0);
  }, []);

  const currentSlide = useRef<ActiveSlide | null>(null);
  const stop = useCallback(() => {
    // The views keep the value they stop at, so it has to be the final one.
    currentSlide.current?.progress.setValue(currentSlide.current.travel);
    currentSlide.current = null;
    setVeil(null);
    setSlide(null);
    dropExtraBottom();
  }, [dropExtraBottom]);

  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
    },
    [],
  );

  // The first position is committed together with the new layout, so nothing on
  // screen moves until the animation itself starts.
  useLayoutEffect(() => {
    if (!slide) return;
    const animation = Animated.timing(slide.progress, {
      toValue: slide.travel,
      duration: SLIDE_MS,
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: true,
    });
    const frame = requestAnimationFrame(() =>
      animation.start(({ finished }) => {
        if (!finished || currentSlide.current !== slide) return;
        currentSlide.current = null;
        setSlide(null);
      }),
    );
    return () => {
      cancelAnimationFrame(frame);
      animation.stop();
    };
  }, [slide]);

  useLayoutEffect(() => {
    if (!veil) return;
    const animation = Animated.timing(veil.opacity, {
      toValue: 0,
      duration: VEIL_MS,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setVeil((current) => (current === veil ? null : current));
    });
    return () => animation.stop();
  }, [veil]);

  const motion = useMemo<AnswerPreviewMotion>(
    () => ({
      animated,
      stop,
      slide: ({ id, index, from, to, list }) => {
        // The layout rounds its half of an offset to whole pixels and the
        // animation does not: a fraction would leave the text blurred.
        const start = PixelRatio.roundToNearestPixel(from);
        const next = {
          id,
          index,
          from: start,
          travel: PixelRatio.roundToNearestPixel(to) - start,
          progress: new Animated.Value(0),
          ...(list ? { list: PixelRatio.roundToNearestPixel(list) } : {}),
        };
        currentSlide.current = next;
        setSlide(next);
      },
      veil: (bottom) =>
        setVeil({ bottom, opacity: new Animated.Value(VEIL_OPACITY) }),
    }),
    [animated, stop],
  );

  const nudgeBy = useCallback((delta: number) => {
    if (!anchor.current) return false;
    anchor.current.move(delta);
    if (moved.current) moved.current.to += delta;
    return true;
  }, []);

  const shiftBy = useCallback(
    (delta: number, shrink: number, target: number) => {
      if (!nudgeBy(delta)) return false;
      moved.current = { from: target - delta, to: target };
      const last = lastScroll.current;
      if (last) {
        // The list learns its position from scroll events, a frame or more
        // later. Until then it would draw rows around the old position and
        // leave the new one empty. Told twice: a second report from the same
        // place has no speed, so nothing is drawn further ahead.
        const event = scrolledTo(last, target);
        lastScroll.current = event;
        announcing.current = true;
        scrollHandler.current?.(event);
        scrollHandler.current?.(event);
        announcing.current = false;
      }
      // The native list clamps its position to a shorter content before the
      // anchor moves it. Keep the old length until the move has landed.
      // One more than that, because the length has to change: Android's
      // `View.scrollTo` redraws the list a frame later, and only a resized
      // content makes it redraw in the frame the new rows are laid out in.
      // Otherwise that frame shows them from the old position, which is empty.
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = setTimeout(dropExtraBottom, 600);
      setExtraBottom(Math.max(0, shrink) + 1);
      return true;
    },
    [dropExtraBottom, nudgeBy],
  );

  const size = useRef({ content: Number.POSITIVE_INFINITY, viewport: 0 });
  const getViewport = useCallback((): ListViewport => {
    const { content, viewport } = size.current;
    return {
      offset: lastScroll.current?.nativeEvent.contentOffset.y ?? 0,
      maxOffset: Math.max(0, content - viewport),
      height: viewport,
    };
  }, []);

  /**
   * Positions of a coasting list may still be waiting when it is moved. Handled
   * after the move they would make it draw rows at the old place for a while,
   * leaving the new one empty. There is no time limit: how late they are
   * depends on how busy the phone is.
   */
  const isStale = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const move = moved.current;
      if (!move) return false;
      const { y } = nativeEvent.contentOffset;
      return Math.abs(y - move.from) < Math.abs(y - move.to);
    },
    [],
  );
  const handlers = useRef<
    Pick<
      ScrollViewProps,
      | 'onScrollBeginDrag'
      | 'onMomentumScrollEnd'
      | 'onLayout'
      | 'onContentSizeChange'
    >
  >({});
  const overrides = useMemo(
    () => ({
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (isStale(event)) return;
        moved.current = null;
        lastScroll.current = event;
        scrollHandler.current?.(event);
      },
      onLayout: (event: LayoutChangeEvent) => {
        size.current.viewport = event.nativeEvent.layout.height;
        handlers.current.onLayout?.(event);
      },
      onContentSizeChange: (width: number, height: number) => {
        size.current.content = height;
        handlers.current.onContentSizeChange?.(width, height);
      },
      onScrollBeginDrag: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        moved.current = null;
        handlers.current.onScrollBeginDrag?.(event);
      },
      onMomentumScrollEnd: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        const move = moved.current;
        handlers.current.onMomentumScrollEnd?.(
          move && isStale(event) ? scrolledTo(event, move.to) : event,
        );
      },
    }),
    [isStale],
  );

  const renderScrollComponent = useCallback(
    ({
      ref,
      children,
      ...props
    }: ScrollViewProps & { ref?: Ref<ScrollViewInstance> }) => {
      const listAnchor = findScrollAnchor(children);
      anchorRef.current = listAnchor ?? ownAnchor;
      scrollHandler.current =
        typeof props.onScroll === 'function' ? props.onScroll : undefined;
      handlers.current = props;
      return (
        <ScrollView
          {...props}
          ref={ref}
          {...overrides}
          {...(!listAnchor && { maintainVisibleContentPosition: KEEP_ANCHOR })}
        >
          {listAnchor ? null : <ListScrollAnchor ref={ownAnchor} />}
          {children}
        </ScrollView>
      );
    },
    [overrides],
  );

  return {
    motion,
    shiftBy,
    nudgeBy,
    listShift,
    getViewport,
    announcing,
    /** Extra padding the list needs below its content for now. */
    extraBottom,
    renderScrollComponent,
    stage: { slide, veil },
  };
}

/** Wraps the list and draws the current motion over it. */
export function AnswerPreviewStage({
  stage: { slide, veil },
  veilInset = 6,
  children,
}: {
  stage: { slide: ActiveSlide | null; veil: ActiveVeil | null };
  /** Inset like the cards, so the edges of the screen do not change. */
  veilInset?: number;
  children: ReactNode;
}) {
  const colors = useRuntimeThemeColors();
  const flat = useSettingsStore((state) => state.surfaceStyle === 'flat');
  return (
    <AnswerSlideContext.Provider value={slide}>
      <CollapseSlideView
        slide={slide?.list ? slide : null}
        ratio={slide?.list ? slide.list / slide.from : 1}
        style={styles.list}
      >
        {children}
      </CollapseSlideView>
      {veil ? (
        <Animated.View
          testID="answer-veil"
          pointerEvents="none"
          style={[
            styles.veil,
            {
              height: veil.bottom,
              left: veilInset,
              right: veilInset,
              opacity: veil.opacity,
              backgroundColor: flat
                ? colors.background
                : colors.backgroundSecondary,
            },
          ]}
        />
      ) : null}
    </AnswerSlideContext.Provider>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  anchor: { position: 'absolute', left: 0, height: 0 },
  veil: { position: 'absolute', top: 0 },
  surface: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, right: 0 },
});
