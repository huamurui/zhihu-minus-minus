import {
  createNativeStackProps,
  createStandardRouterNavigator,
  type Href,
  IsWithinNativeNavigator,
  type NativeStackDescriptorMap,
  NativeStackView,
  type NavigatorContentProps,
  Stack,
} from 'expo-router';
import type {
  NativeStackNavigationEventMap,
  NativeStackNavigationOptions,
} from 'expo-router/native-stack';
import {
  Header,
  HeaderBackButton,
  HeaderHeightContext,
  HeaderShownContext,
  type NavigationAction,
  SafeAreaProviderCompat,
} from 'expo-router/react-navigation';
import {
  Children,
  type ComponentProps,
  createElement,
  isValidElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { GlassNavigationButton } from '@/components/navigation/GlassNavigationButton';
import { useIsLiquidGlassActive } from '@/components/surfaces/FloatingSurface';
import { useRuntimeThemeColors } from '@/components/Themed';
import { trace } from '@/features/diagnostics/tapTrace';
import {
  predictiveBackDestinationId,
  predictiveBackSurfaceId,
  supportsPredictiveBack,
} from '@/modules/predictive-back';
import { useSettingsStore } from '@/store/useSettingsStore';
import {
  EdgeSwipeGesture,
  EdgeSwipeLayer,
  EdgeSwipeProvider,
  useEdgeSwipeState,
} from './EdgeSwipeBack';
import {
  getDefaultSwipeBackMode,
  isSwipeBackRoute,
  PARALLAX,
  UNDERLAY_DIM,
} from './edgeSwipe';
import { getPaneFrames, getVisiblePanes, shouldUseTwoPanes } from './layout';
import {
  PaneContext,
  PaneEnteringContext,
  usePaneDimensions,
} from './PaneContext';
import { PaneDivider } from './PaneDivider';
import { PaneReadingToggle } from './PaneReadingToggle';
import { PaneStackRouter } from './PaneStackRouter';
import {
  PaneReadingContext,
  SelectedContentContext,
  selectedContentKey,
} from './reading';
import { resolvePaneDetailHref } from './selection';
import {
  TitleTransitionProvider,
  useTitleTransitionActiveForRoute,
} from './TitleTransition';
import { PaneSelectionContext } from './usePaneRouter';
import { usePredictiveBack } from './usePredictiveBack';

type StackEvents = {
  [K in keyof NativeStackNavigationEventMap]: NativeStackNavigationEventMap[K] & {
    canPreventDefault: false;
  };
};
type ContentProps = NavigatorContentProps<
  NativeStackNavigationOptions,
  StackEvents,
  object,
  {
    dispatchNavigation: (action: NavigationAction) => void;
    navigatorKey: string;
    isPreloaded: (key: string) => boolean;
    isRemovalPrevented: (key: string) => boolean;
    hasChildNavigator: boolean;
    pop: (count: number, sourceRouteKey: string) => void;
  }
>;

type RetainedRoute = {
  predictiveExit?: boolean;
  route: ContentProps['state']['routes'][number];
  descriptor: ContentProps['descriptors'][string];
  index: number;
  left: number;
  width: number;
  height: number;
  twoPane: boolean;
};

const ENTER_MS = 280;
const ENTER_FALLBACK_MS = 1500;
const EXIT_MS = 220;
const PREPARE_MS = 48;
/** `progress` 小于 0 是准备阶段：页面在原位，几乎透明；0 到 1 才是滑进来。 */
const PREPARE_FROM = -1;
const PREPARE_TO = -0.5;
const SLIDE_STAGES = [PREPARE_FROM, PREPARE_TO, -0.49, 0, 1];

function StackContent(props: ContentProps) {
  const mode = useSettingsStore((s) => s.largeScreenLayoutMode);
  const dimensions = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const enabled = shouldUseTwoPanes(mode, dimensions.width, insets);
  if (Platform.OS === 'ios' && !enabled) {
    // Expo Router passes its full navigation descriptors at runtime; the
    // standard navigator type exposes only their shared options/render subset.
    return (
      <IsWithinNativeNavigator.Provider value>
        <NativeStackView
          state={props.state}
          descriptors={props.descriptors as NativeStackDescriptorMap}
          emit={props.emitter.emit}
          isPreloaded={props.isPreloaded}
          isRemovalPrevented={props.isRemovalPrevented}
          pop={props.pop}
        />
      </IsWithinNativeNavigator.Provider>
    );
  }
  return (
    <AdaptiveStackContent
      {...props}
      enabled={enabled}
      dimensions={dimensions}
    />
  );
}

function AdaptiveStackContent({
  state,
  descriptors,
  actions,
  dispatchNavigation,
  navigatorKey,
  isRemovalPrevented,
  hasChildNavigator,
  pop,
  enabled,
  dimensions,
}: ContentProps & {
  enabled: boolean;
  dimensions: ReturnType<typeof useWindowDimensions>;
}) {
  const colors = useRuntimeThemeColors();
  const savedRatio = useSettingsStore((s) => s.largeScreenListRatio);
  const predictiveBackEnabled = useSettingsStore(
    (settings) => settings.androidPredictiveBackEnabled,
  );
  const swipeBackSettingEnabled = useSettingsStore(
    (settings) => settings.androidSwipeBackEnabled,
  );
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    );
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (initial) => {
        if (mounted) setReduceMotion((current) => current ?? initial);
      },
      () => {
        // Wait for a preference event if the initial native read is unavailable.
      },
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  const [ratio, setRatio] = useState(savedRatio);
  const [measurement, setMeasurement] = useState<{
    width: number;
    height: number;
    windowWidth: number;
    windowHeight: number;
  } | null>(null);
  // Ignore the old container measurement immediately when the window changes.
  const size =
    measurement?.windowWidth === dimensions.width &&
    measurement.windowHeight === dimensions.height
      ? measurement
      : null;
  useEffect(() => setRatio(savedRatio), [savedRatio]);
  const width = size?.width ?? dimensions.width;
  const height = size?.height ?? dimensions.height;
  const panes = getVisiblePanes(state.routes, state.index, enabled);
  const activeRoute = state.routes[state.index];
  const activeKey = activeRoute?.key;
  const previousKey = state.routes[state.index - 1]?.key;
  const target =
    Platform.OS === 'android' &&
    Number(Platform.Version) >= 34 &&
    supportsPredictiveBack &&
    previousKey &&
    !enabled &&
    predictiveBackEnabled &&
    reduceMotion === false &&
    !hasChildNavigator &&
    activeKey &&
    descriptors[activeKey]?.options.gestureEnabled !== false &&
    !isRemovalPrevented(activeKey)
      ? activeKey
      : undefined;
  const transition = useRef({
    key: activeKey,
    sequence: 0,
    routeKeys: state.routes.map((route) => route.key),
    returning: false,
    covered: undefined as string | undefined,
  });
  if (transition.current.key !== activeKey) {
    const returning =
      !!activeKey && transition.current.routeKeys.includes(activeKey);
    transition.current = {
      key: activeKey,
      sequence: transition.current.sequence + 1,
      routeKeys: state.routes.map((route) => route.key),
      returning,
      // The page a push has just put another one on. A replaced page is gone,
      // so there is nothing to slide over.
      covered:
        !returning && previousKey === transition.current.key
          ? previousKey
          : undefined,
    };
  }
  // Android single pane: opening, the back button, 滑动返回 and the system Back
  // gesture all slide pages sideways. Panes side by side keep the fade.
  const slides = Platform.OS === 'android' && !enabled;
  const selectDetail = useCallback(
    (sourceKey: string, href: Href) => {
      if (!enabled || sourceKey !== panes.listKey) return false;
      const destination = resolvePaneDetailHref(href);
      if (!destination) return false;
      // A list selection opens one answer, irrespective of the phone reading mode.
      if (destination.name === 'answer/[id]')
        destination.params.readingMode = 'detail';
      dispatchNavigation({
        type: 'PUSH',
        target: navigatorKey,
        payload: { ...destination, paneSelectionSource: sourceKey },
      });
      return true;
    },
    [enabled, panes.listKey, dispatchNavigation, navigatorKey],
  );
  const insets = useSafeAreaInsets();
  const [expandedKey, setExpandedKey] = useState<string>();
  const rootDetail = panes.detailKey
    ? state.routes[
        state.routes.findIndex((route) => route.key === panes.listKey) + 1
      ]
    : undefined;
  const rootKey = rootDetail?.key;
  const selected = useMemo(
    () => rootDetail && selectedContentKey(rootDetail),
    [rootDetail],
  );
  const expanded = !!rootKey && rootKey === expandedKey;
  const reading = useMemo(
    () =>
      rootKey
        ? {
            expanded,
            toggle: () =>
              setExpandedKey((current) =>
                current === rootKey ? undefined : rootKey,
              ),
          }
        : null,
    [rootKey, expanded],
  );
  const frames = getPaneFrames(width, ratio, insets, expanded);
  const detailLeft = frames.detail.left;
  const listWidth = frames.list.width;
  const previousPane = getVisiblePanes(state.routes, state.index - 1, enabled);
  const underlayKeys = panes.fullKey
    ? [previousPane.fullKey, previousPane.listKey, previousPane.detailKey]
    : panes.detailKey
      ? [previousPane.detailKey]
      : [];
  const previous = useRef<{
    activeKey: string | undefined;
    routeKeys: string[];
    active: RetainedRoute | null;
  } | null>(null);
  const [exiting, setExiting] = useState<RetainedRoute | null>(null);
  const completedExit = useRef<string | null>(null);
  const [, markExitComplete] = useReducer((version: number) => version + 1, 0);
  const finishExit = useCallback((routeKey: string) => {
    completedExit.current = routeKey;
    setExiting((current) => (current?.route.key === routeKey ? null : current));
    markExitComplete();
  }, []);
  const committed = usePredictiveBack(
    target,
    previousKey,
    state.routes,
    pop,
    finishExit,
  );
  // 跟手滑动返回：只在白名单页面（见 edgeSwipe.ts）的单栏模式下开启。
  const swipeExitKey = useRef<string | null>(null);
  const latestRouteKeys = useRef<string[]>([]);
  latestRouteKeys.current = state.routes.map((route) => route.key);
  const swipeEnabled =
    Platform.OS === 'android' &&
    swipeBackSettingEnabled &&
    !enabled &&
    !hasChildNavigator &&
    !!previousKey &&
    !!activeKey &&
    isSwipeBackRoute(activeRoute?.name ?? '') &&
    descriptors[activeKey]?.options.gestureEnabled !== false &&
    !isRemovalPrevented(activeKey) &&
    !exiting;
  useEffect(() => {
    trace(
      `手势 可用=${swipeEnabled} 页面=${activeRoute?.name} 上一页=${!!previousKey} 双栏=${enabled} 子导航=${hasChildNavigator} 退出中=${!!exiting}`,
    );
  }, [
    swipeEnabled,
    activeRoute?.name,
    previousKey,
    enabled,
    hasChildNavigator,
    exiting,
  ]);
  const commitSwipe = useCallback(
    (sourceKey: string) => {
      swipeExitKey.current = sourceKey;
      pop(1, sourceKey);
      // 出栈被拦下时当前页还停在屏幕外，把它拉回来。
      setTimeout(() => {
        if (
          swipeExitKey.current === sourceKey &&
          latestRouteKeys.current.includes(sourceKey)
        ) {
          swipeExitKey.current = null;
          resetSwipeRef.current();
        }
      }, 600);
    },
    [pop],
  );
  const swipe = useEdgeSwipeState(width);
  const resetSwipeRef = useRef(swipe.reset);
  resetSwipeRef.current = swipe.reset;
  // 滑动返回时当前页已经移出屏幕，出栈后直接卸载，不再播放淡出动画。
  const swipedOut =
    !!swipeExitKey.current &&
    previous.current?.active?.route.key === swipeExitKey.current &&
    !state.routes.some((route) => route.key === swipeExitKey.current);
  const pendingExit =
    !swipedOut &&
    Platform.OS === 'android' &&
    previous.current?.activeKey !== activeKey &&
    activeKey &&
    previous.current?.routeKeys.includes(activeKey) &&
    previous.current.active &&
    !state.routes.some((route) => route.key === previous.current?.activeKey)
      ? committed &&
        committed.source === previous.current.activeKey &&
        committed.destination === activeKey
        ? { ...previous.current.active, predictiveExit: true }
        : previous.current.active
      : null;
  const retained =
    pendingExit ?? (transition.current.returning ? exiting : null);
  useEffect(() => {
    if (!swipedOut) return;
    swipeExitKey.current = null;
    // 等移出屏幕的页面真正卸载后再清理，否则它可能先回到原位闪一帧。
    // 不随重渲染取消：清理只改共享值，组件卸载后执行也无害。
    setTimeout(() => resetSwipeRef.current(), 150);
  });
  useLayoutEffect(() => {
    if (pendingExit) {
      if (completedExit.current === pendingExit.route.key) {
        setExiting(null);
      } else {
        completedExit.current = null;
        setExiting(pendingExit);
      }
    } else if (!transition.current.returning) setExiting(null);
    previous.current = {
      activeKey,
      routeKeys: state.routes.map((route) => route.key),
      active:
        activeRoute && descriptors[activeRoute.key]
          ? {
              route: activeRoute,
              descriptor: descriptors[activeRoute.key],
              index: state.index,
              left: activeRoute.key === panes.detailKey ? detailLeft : 0,
              width:
                activeRoute.key === panes.detailKey
                  ? frames.detail.width
                  : width,
              height,
              twoPane: !!panes.listKey,
            }
          : null,
    };
  });
  const commitRatio = useCallback((next: number) => {
    setRatio(next);
    useSettingsStore.getState().updateSettings({ largeScreenListRatio: next });
  }, []);
  const cancelResize = useCallback(() => {
    setRatio(useSettingsStore.getState().largeScreenListRatio);
  }, []);

  return (
    <PaneSelectionContext.Provider value={selectDetail}>
      <TitleTransitionProvider activeRouteKey={activeKey} enabled={!slides}>
        <EdgeSwipeProvider value={swipe.state}>
          <EdgeSwipeGesture
            state={swipe.state}
            enabled={swipeEnabled}
            defaultMode={getDefaultSwipeBackMode(activeRoute?.name ?? '')}
            sourceKey={activeKey}
            destinationKey={previousKey}
            onCommit={commitSwipe}
          >
            <View
              style={[styles.container, { backgroundColor: colors.background }]}
              testID="adaptive-stack"
              onLayout={({ nativeEvent: { layout } }) => {
                if (layout.width > 0 && layout.height > 0) {
                  setMeasurement((previous) =>
                    previous?.width === layout.width &&
                    previous.height === layout.height &&
                    previous.windowWidth === dimensions.width &&
                    previous.windowHeight === dimensions.height
                      ? previous
                      : {
                          width: layout.width,
                          height: layout.height,
                          windowWidth: dimensions.width,
                          windowHeight: dimensions.height,
                        },
                  );
                }
              }}
            >
              {panes.listKey && !panes.detailKey ? (
                <View
                  style={[
                    styles.empty,
                    { left: detailLeft, right: insets.right },
                  ]}
                  testID="adaptive-empty-detail"
                >
                  <Text style={{ color: colors.textSecondary }}>
                    选择左侧内容
                  </Text>
                </View>
              ) : null}
              {[...state.routes, ...(retained ? [retained.route] : [])].map(
                (route, index) => {
                  const retainedRoute =
                    retained?.route.key === route.key ? retained : null;
                  const isExiting = retainedRoute !== null;
                  const previewSource =
                    route.key === previousKey ? target : undefined;
                  const descriptor =
                    retainedRoute?.descriptor ?? descriptors[route.key];
                  const isList = route.key === panes.listKey;
                  const isDetail = route.key === panes.detailKey;
                  const visible =
                    isExiting ||
                    (isList && !expanded) ||
                    isDetail ||
                    route.key === panes.fullKey;
                  const underlay =
                    Platform.OS === 'android' &&
                    !visible &&
                    (!!previewSource ||
                      (!transition.current.returning &&
                        underlayKeys.includes(route.key)));
                  // 上一页保持绘制层级，平时透明，手势开始时立即显示。
                  const swipeUnderlay =
                    swipeEnabled && route.key === previousKey;
                  const isActive = route.key === activeKey;
                  const underlayMotion =
                    slides && route.key === transition.current.covered
                      ? 'cover'
                      : slides &&
                          isActive &&
                          retained &&
                          !retained.predictiveExit
                        ? 'uncover'
                        : undefined;
                  const paneWidth = retainedRoute
                    ? retainedRoute.width
                    : isList
                      ? listWidth
                      : isDetail
                        ? frames.detail.width
                        : width;
                  return (
                    <RoutePane
                      key={route.key}
                      routeKey={route.key}
                      twoPane={retainedRoute?.twoPane ?? !!panes.listKey}
                      testID={`adaptive-route-${route.key}`}
                      left={
                        retainedRoute?.left ??
                        (isDetail ? detailLeft : isList ? frames.list.left : 0)
                      }
                      reading={isDetail ? reading : null}
                      selected={isList ? selected : undefined}
                      width={paneWidth}
                      height={retainedRoute?.height ?? height}
                      visible={visible}
                      predictiveExit={retainedRoute?.predictiveExit === true}
                      previewDestination={!!previewSource}
                      background={underlay || swipeUnderlay}
                      active={isActive && !isList}
                      slides={slides}
                      slidesIn={
                        !isActive ||
                        transition.current.returning ||
                        transition.current.covered !== undefined
                      }
                      underlayMotion={underlayMotion}
                      exiting={isExiting}
                      reduceMotion={reduceMotion === true}
                      animateEntry={
                        Platform.OS !== 'android' ||
                        !transition.current.returning
                      }
                      onExited={finishExit}
                      expand={
                        route.name !== 'user/[id]/index' &&
                        route.name !== 'user/[id]/stream'
                      }
                      transitionSequence={transition.current.sequence}
                    >
                      <EdgeSwipeLayer
                        routeKey={route.key}
                        hiddenWhenIdle={swipeUnderlay && !visible && !underlay}
                      >
                        <AdaptiveScreen
                          surfaceId={
                            previewSource
                              ? predictiveBackDestinationId(previewSource)
                              : predictiveBackSurfaceId(route.key)
                          }
                          options={descriptor.options}
                          canGoBack={(retainedRoute?.index ?? state.index) > 0}
                          onBack={actions.back}
                          previousTitle={
                            descriptors[state.routes[index - 1]?.key]?.options
                              .title
                          }
                        >
                          {descriptor.render()}
                        </AdaptiveScreen>
                      </EdgeSwipeLayer>
                    </RoutePane>
                  );
                },
              )}
              {panes.listKey && !expanded ? (
                <PaneDivider
                  leftInset={frames.list.left}
                  width={frames.available}
                  ratio={ratio}
                  onChange={setRatio}
                  onCommit={commitRatio}
                  onCancel={cancelResize}
                />
              ) : null}
            </View>
          </EdgeSwipeGesture>
        </EdgeSwipeProvider>
      </TitleTransitionProvider>
    </PaneSelectionContext.Provider>
  );
}

type AnimationEnd = (result: { finished: boolean }) => void;

const prepareTiming = (value: Animated.Value, toValue: number) =>
  Animated.timing(value, {
    toValue,
    duration: PREPARE_MS,
    easing: Easing.linear,
    useNativeDriver: true,
  });

function startNow(
  animation: Animated.CompositeAnimation,
  onEnd: AnimationEnd,
): () => void {
  animation.start(onEnd);
  return () => animation.stop();
}

/**
 * 新页在屏幕外时系统不会真的画它，第一次露出来那几帧要集中准备文字和图片，会掉帧。
 * 所以先让它在原位、几乎透明地画一遍（`prepare`），画好再从屏幕外滑进来。
 * 准备动画每帧都要重画，画得慢它就结束得晚，不会在没画完时就开始滑。
 */
function startAfterFirstDraw(
  prepare: Animated.CompositeAnimation,
  animation: Animated.CompositeAnimation,
  onEnd: AnimationEnd,
  onStart?: () => void,
): () => void {
  let stopped = false;
  const frame = requestAnimationFrame(() => {
    prepare.start(() => {
      if (stopped) return;
      onStart?.();
      animation.start(onEnd);
    });
  });
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    prepare.stop();
    animation.stop();
  };
}

function RoutePane({
  reading,
  selected,
  routeKey,
  twoPane,
  testID,
  left,
  width,
  height,
  visible,
  predictiveExit,
  previewDestination,
  background,
  active,
  slides,
  slidesIn,
  underlayMotion,
  exiting,
  reduceMotion,
  animateEntry,
  onExited,
  expand,
  transitionSequence,
  children,
}: {
  reading: React.ContextType<typeof PaneReadingContext>;
  selected?: string;
  routeKey: string;
  twoPane: boolean;
  testID: string;
  left: number;
  width: number;
  height: number;
  visible: boolean;
  predictiveExit: boolean;
  previewDestination: boolean;
  background: boolean;
  active: boolean;
  slides: boolean;
  /** False for a page that replaced another one, which fades in instead. */
  slidesIn: boolean;
  underlayMotion?: 'cover' | 'uncover';
  exiting: boolean;
  reduceMotion: boolean;
  animateEntry: boolean;
  onExited: (routeKey: string) => void;
  expand: boolean;
  transitionSequence: number;
  children: ReactNode;
}) {
  const hasTitleTransition = useTitleTransitionActiveForRoute(routeKey);
  const useGlass = useIsLiquidGlassActive();
  const focused = useRef(false);
  const isEntering =
    visible && active && animateEntry && transitionSequence > 0;
  const progress = useRef(
    new Animated.Value(
      isEntering ? (slides && slidesIn ? PREPARE_FROM : 0) : 1,
    ),
  ).current;
  const slide = slides && slidesIn;
  const [stage, setStage] = useState<'preparing' | 'moving' | 'settled'>(
    !isEntering || reduceMotion ? 'settled' : slide ? 'preparing' : 'moving',
  );
  const entering = stage !== 'settled';
  const latest = useRef({ exiting, underlayMotion });
  latest.current = { exiting, underlayMotion };
  const lastTransition = useRef(0);
  useLayoutEffect(() => {
    if (
      !visible ||
      !active ||
      exiting ||
      lastTransition.current === transitionSequence
    ) {
      return;
    }
    lastTransition.current = transitionSequence;
    progress.stopAnimation();
    if (!animateEntry || reduceMotion) {
      progress.setValue(1);
      setStage('settled');
      return;
    }
    progress.setValue(slide ? PREPARE_FROM : 0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: ENTER_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    const settle = () => setStage('settled');
    const stop = slide
      ? startAfterFirstDraw(
          prepareTiming(progress, PREPARE_TO),
          animation,
          settle,
          () => {
            progress.setValue(0);
            setStage('moving');
          },
        )
      : startNow(animation, settle);
    // 结束回调没来时（比如动画中途切到后台），页面也不能一直停在「正在打开」。
    const fallback = setTimeout(settle, ENTER_FALLBACK_MS);
    return () => {
      clearTimeout(fallback);
      stop();
      settle();
      // Going back halfway through slides out from where the page is now.
      if (!slides || !latest.current.exiting) progress.setValue(1);
    };
  }, [
    active,
    animateEntry,
    exiting,
    progress,
    reduceMotion,
    slide,
    slides,
    transitionSequence,
    visible,
  ]);
  useLayoutEffect(() => {
    if (!exiting || predictiveExit) return;
    if (!slides) {
      progress.stopAnimation();
      progress.setValue(1);
    }
    if (reduceMotion) {
      onExited(routeKey);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 0,
      duration: EXIT_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) onExited(routeKey);
    });
    return () => animation.stop();
  }, [
    exiting,
    onExited,
    predictiveExit,
    progress,
    reduceMotion,
    routeKey,
    slides,
  ]);
  // 0 at rest, 1 when shifted aside under a page that covers it completely.
  const covered = useRef(new Animated.Value(0)).current;
  const covering = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: every navigation starts its own movement.
  useLayoutEffect(() => {
    if (!underlayMotion || reduceMotion) return;
    const cover = underlayMotion === 'cover';
    // An interrupted opening moves back from where it is, like the page above.
    if (!cover && !covering.current) covered.setValue(1);
    covering.current = cover;
    const animation = Animated.timing(covered, {
      toValue: cover ? 1 : 0,
      duration: cover ? ENTER_MS : EXIT_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    // Fully hidden by now. Rest in place, where the back gestures expect it.
    const rest = () => {
      covering.current = false;
      covered.setValue(0);
    };
    const onEnd: AnimationEnd = ({ finished }) => {
      if (finished) rest();
    };
    // 和上面那页同时开始：准备的时长一样，只是这里没有东西要准备。
    const stop = cover
      ? startAfterFirstDraw(prepareTiming(covered, 0), animation, onEnd)
      : startNow(animation, onEnd);
    return () => {
      stop();
      if (latest.current.underlayMotion !== 'uncover') rest();
    };
  }, [covered, reduceMotion, transitionSequence, underlayMotion]);
  useEffect(() => {
    if (!visible && focused.current) {
      focused.current = false;
      Keyboard.dismiss();
    }
  }, [visible]);
  // Keep native ScrollView/Pager geometry while covered. Collapsing a screen or
  // pausing its effects can reset scroll offsets, refreshes and header state.
  const [lastFrame, setLastFrame] = useState({ width, height, left });
  if (
    visible &&
    (lastFrame.width !== width ||
      lastFrame.height !== height ||
      lastFrame.left !== left)
  ) {
    setLastFrame({ width, height, left });
  }
  // A hidden route may have last been visible in a narrow pane before rotation.
  // Render its preview at the destination size without activating that pane.
  const frame =
    visible || previewDestination ? { width, height, left } : lastFrame;
  const windowInsets = useSafeAreaInsets();
  // Stable identity matters: route-level Stack.Screen updates options in a layout
  // effect. Recreating this value on each descriptor update causes a render loop.
  const value = useMemo(
    () => ({
      width: frame.width,
      height: frame.height,
      visible: visible && !predictiveExit,
      routeKey,
      twoPane,
      windowInsets,
      fixedHeaderEntryProgress: expand || slides ? undefined : progress,
    }),
    [
      frame.width,
      frame.height,
      visible,
      predictiveExit,
      routeKey,
      twoPane,
      windowInsets,
      expand,
      progress,
      slides,
    ],
  );
  // The split frames already exclude the two outside edges. Do not let
  // nested safe-area consumers add them again at either side of the divider.
  const paneInsets = useMemo(
    () => (twoPane ? { ...windowInsets, left: 0, right: 0 } : windowInsets),
    [twoPane, windowInsets],
  );
  const webProps = Platform.OS === 'web' ? { inert: !visible } : {};
  // Keep visibility independent of native-driven opacity on retained routes.
  return (
    <View
      {...webProps}
      testID={testID}
      onFocusCapture={() => {
        focused.current = true;
      }}
      onBlurCapture={() => {
        focused.current = false;
      }}
      pointerEvents={
        // 准备阶段页面看不见却在原位，连点的第二下不能点到它。
        visible && !exiting && stage !== 'preparing' ? 'auto' : 'none'
      }
      accessibilityElementsHidden={!visible || exiting}
      importantForAccessibility={
        visible && !exiting ? 'auto' : 'no-hide-descendants'
      }
      style={[styles.route, frame, { opacity: visible || background ? 1 : 0 }]}
    >
      <Animated.View
        testID={`${testID}-transition`}
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: slide
              ? progress.interpolate({
                  // 准备时透明度要有变化，系统才会每帧重画。
                  inputRange: SLIDE_STAGES,
                  outputRange: [0.005, 0.012, 1, 1, 1],
                })
              : exiting
                ? progress
                : (hasTitleTransition && Platform.OS !== 'android') || useGlass
                  ? 1
                  : progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [Platform.OS === 'android' ? 0.05 : 0.15, 1],
                    }),
            ...(slide
              ? {
                  transform: [
                    {
                      translateX: progress.interpolate({
                        inputRange: SLIDE_STAGES,
                        outputRange: [0, 0, frame.width, frame.width, 0],
                      }),
                    },
                    {
                      translateX: covered.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, -PARALLAX * frame.width],
                      }),
                    },
                  ],
                }
              : expand && !hasTitleTransition && !exiting
                ? {
                    transform: [
                      {
                        scale: progress.interpolate({
                          inputRange: [0, 1],
                          outputRange: [twoPane ? 1.008 : 1.03, 1],
                        }),
                      },
                    ],
                  }
                : {}),
          },
        ]}
      >
        <PaneContext.Provider value={value}>
          <SafeAreaProviderCompat>
            <SafeAreaInsetsContext.Provider value={paneInsets}>
              <SelectedContentContext.Provider value={selected}>
                <PaneReadingContext.Provider value={reading}>
                  <PaneEnteringContext.Provider value={entering}>
                    {children}
                  </PaneEnteringContext.Provider>
                </PaneReadingContext.Provider>
              </SelectedContentContext.Provider>
            </SafeAreaInsetsContext.Provider>
          </SafeAreaProviderCompat>
        </PaneContext.Provider>
        {underlayMotion ? (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              styles.dim,
              {
                opacity: covered.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, UNDERLAY_DIM],
                }),
              },
            ]}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

function AdaptiveScreen({
  surfaceId,
  options,
  children,
  onBack,
  canGoBack,
  previousTitle,
}: {
  surfaceId: string;
  options: NativeStackNavigationOptions;
  children: React.ReactNode;
  onBack: () => void;
  canGoBack: boolean;
  previousTitle?: string;
}) {
  const insets = useSafeAreaInsets();
  const dimensions = usePaneDimensions();
  const colors = useRuntimeThemeColors();
  const useGlass = useIsLiquidGlassActive();
  const [headerHeight, setHeaderHeight] = useState(56 + insets.top);
  const reading = useContext(PaneReadingContext);
  const shown = options.headerShown !== false;
  const tintColor =
    typeof options.headerTintColor === 'string'
      ? options.headerTintColor
      : colors.primary;
  const itemProps = { tintColor, canGoBack };
  // Native moves this surface sideways during the system Back gesture.
  // Its ancestors handle layout, visibility and ordinary route transitions.
  return (
    <View
      collapsable={Platform.OS === 'android' ? false : undefined}
      nativeID={Platform.OS === 'android' ? surfaceId : undefined}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {shown ? (
        <View
          onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
        >
          <Header
            layout={dimensions}
            title={options.title ?? ''}
            headerTitle={options.headerTitle}
            headerTitleStyle={options.headerTitleStyle}
            headerStyle={options.headerStyle}
            headerTintColor={tintColor}
            headerShadowVisible={options.headerShadowVisible}
            headerLeft={
              options.headerLeft
                ? () =>
                    options.headerLeft?.({ ...itemProps, label: previousTitle })
                : canGoBack
                  ? () =>
                      useGlass ? (
                        <GlassNavigationButton
                          icon="back"
                          onPress={onBack}
                          color={tintColor}
                          accessibilityLabel="返回"
                          style={styles.headerBackBtn}
                        />
                      ) : (
                        <HeaderBackButton
                          onPress={onBack}
                          tintColor={tintColor}
                          displayMode="minimal"
                          accessibilityLabel="返回"
                        />
                      )
                  : undefined
            }
            headerRight={
              reading
                ? () => (
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center' }}
                    >
                      <PaneReadingToggle color={tintColor} />
                      {options.headerRight?.(itemProps)}
                    </View>
                  )
                : options.headerRight
                  ? () => options.headerRight?.(itemProps)
                  : undefined
            }
          />
        </View>
      ) : null}
      <HeaderShownContext.Provider value={shown}>
        <HeaderHeightContext.Provider value={shown ? headerHeight : 0}>
          <View style={styles.container}>{children}</View>
        </HeaderHeightContext.Provider>
      </HeaderShownContext.Provider>
    </View>
  );
}

export const TwoPaneStack = createStandardRouterNavigator(
  StackContent,
  PaneStackRouter,
  {
    createProps: (args) => ({
      ...createNativeStackProps(args),
      // A child navigator (e.g. dev) handles Back before its enclosing route.
      hasChildNavigator: !!args.state.routes[args.state.index]?.state,
      dispatchNavigation: args.dispatch,
      navigatorKey: args.state.key,
    }),
  },
);

function AdaptiveStackHost(props: ComponentProps<typeof Stack>) {
  // Expo's native Stack unwraps Stack.Screen itself. A standard navigator
  // instead expects its own Screen marker when reading layout options.
  const adaptiveChildren = useMemo(
    () =>
      Children.map(props.children, (child) =>
        isValidElement<ComponentProps<typeof Stack.Screen>>(child) &&
        child.type === Stack.Screen
          ? createElement(TwoPaneStack.Screen, {
              ...child.props,
              key: child.key,
            })
          : child,
      ),
    [props.children],
  );
  return (
    <TwoPaneStack {...props} activityEnabled={false}>
      {adaptiveChildren}
    </TwoPaneStack>
  );
}

export const AdaptiveStack = Object.assign(AdaptiveStackHost, {
  Screen: Stack.Screen,
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBackBtn: { marginLeft: 8 },
  route: { position: 'absolute', top: 0, overflow: 'hidden' },
  dim: { backgroundColor: '#000' },
  empty: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
