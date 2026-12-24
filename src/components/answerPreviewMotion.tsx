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
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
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
const COVER_MS = 80;
const REVEAL_MS = 160;

type ActiveSlide = Pick<AnswerSlide, 'id' | 'index' | 'list'> & CollapseSlide;

interface ActiveCover {
  bottom: number;
  opacity: Animated.Value;
  ready: () => void;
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

/** 回答展开和收起时的画面：后面的内容滑动，或者遮住要换掉的部分再露出来。 */
export function useAnswerPreviewMotion() {
  const performanceMode = useSettingsStore((state) => state.performanceMode);
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled?.()
      ?.then?.((enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      ?.catch?.(() => undefined);
    const subscription = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (enabled) => setReduceMotion(Boolean(enabled)),
    );
    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);
  const animated = !performanceMode && !reduceMotion;

  const [slide, setSlide] = useState<ActiveSlide | null>(null);
  const [cover, setCover] = useState<ActiveCover | null>(null);
  const [extraBottom, setExtraBottom] = useState(0);
  const currentCover = useRef<ActiveCover | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorRef = useRef<RefObject<ScrollAnchor | null> | null>(null);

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
    currentCover.current = null;
    setCover(null);
    setSlide(null);
    dropExtraBottom();
  }, [dropExtraBottom]);

  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      currentCover.current = null;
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
    if (!cover) return;
    const animation = Animated.timing(cover.opacity, {
      toValue: 1,
      duration: COVER_MS,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && currentCover.current === cover) cover.ready();
    });
    return () => animation.stop();
  }, [cover]);

  const motion = useMemo<AnswerPreviewMotion>(
    () => ({
      animated,
      stop,
      slide: ({ id, index, from, to, list }) => {
        const next = {
          id,
          index,
          from,
          travel: to - from,
          progress: new Animated.Value(0),
          ...(list ? { list } : {}),
        };
        currentSlide.current = next;
        setSlide(next);
      },
      cover: (bottom, ready) => {
        const next = { bottom, ready, opacity: new Animated.Value(0) };
        currentCover.current = next;
        setCover(next);
      },
      reveal: () => {
        const current = currentCover.current;
        if (!current) return;
        Animated.timing(current.opacity, {
          toValue: 0,
          duration: REVEAL_MS,
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (finished && currentCover.current === current) stop();
        });
      },
    }),
    [animated, stop],
  );

  const shiftBy = useCallback(
    (delta: number, shrink: number) => {
      const anchor = anchorRef.current?.current;
      if (!anchor) return false;
      anchor.scrollBy(delta);
      // The native list clamps its position to a shorter content before the
      // anchor moves it. Keep the old length until the move has landed.
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = setTimeout(dropExtraBottom, 600);
      setExtraBottom(Math.max(0, shrink));
      return true;
    },
    [dropExtraBottom],
  );

  const renderScrollComponent = useCallback(
    ({
      ref,
      children,
      ...props
    }: ScrollViewProps & { ref?: Ref<ScrollViewInstance> }) => {
      anchorRef.current = findScrollAnchor(children);
      return (
        <ScrollView {...props} ref={ref}>
          {children}
        </ScrollView>
      );
    },
    [],
  );

  return {
    motion,
    shiftBy,
    /** Extra padding the list needs below its content for now. */
    extraBottom,
    renderScrollComponent,
    stage: { slide, cover },
  };
}

/** Wraps the list and draws the current motion over it. */
export function AnswerPreviewStage({
  stage: { slide, cover },
  children,
}: {
  stage: { slide: ActiveSlide | null; cover: ActiveCover | null };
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
      {cover ? (
        <Animated.View
          testID="answer-cover"
          pointerEvents="none"
          style={[
            styles.cover,
            {
              height: cover.bottom,
              opacity: cover.opacity,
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
  // Inset like the cards, so the edges of the screen do not change.
  cover: { position: 'absolute', top: 0, left: 6, right: 6 },
  surface: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, right: 0 },
});
