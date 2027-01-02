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
import {
  predictiveBackDestinationId,
  predictiveBackSurfaceId,
  supportsPredictiveBack,
} from '@/modules/predictive-back';
import { useSettingsStore } from '@/store/useSettingsStore';
import { holdQueryUpdates } from '@/utils/queryUpdates';
import { getPaneFrames, getVisiblePanes, shouldUseTwoPanes } from './layout';
import {
  PaneEnteringContext,
  PaneProvider,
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

function StackContent(props: ContentProps) {
  const mode = useSettingsStore((s) => s.largeScreenLayoutMode);
  const dimensions = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = shouldUseTwoPanes(mode, dimensions.width, insets);
  // On iOS the two layouts are different containers and swapping them mounts
  // every page again. A phone turned for a full-screen video can be wide enough
  // for two panes: wait until the video is closed, or it starts over.
  const wasTwoPane = useRef(wide);
  const playing = props.state.routes[props.state.index]?.name === 'video/[id]';
  const enabled =
    wide && !(Platform.OS === 'ios' && playing && !wasTwoPane.current);
  useLayoutEffect(() => {
    wasTwoPane.current = enabled;
  }, [enabled]);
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
  });
  if (transition.current.key !== activeKey) {
    transition.current = {
      key: activeKey,
      sequence: transition.current.sequence + 1,
      routeKeys: state.routes.map((route) => route.key),
      returning:
        !!activeKey && transition.current.routeKeys.includes(activeKey),
    };
  }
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
  const pendingExit =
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
      <TitleTransitionProvider activeRouteKey={activeKey}>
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
              style={[styles.empty, { left: detailLeft, right: insets.right }]}
              testID="adaptive-empty-detail"
            >
              <Text style={{ color: colors.textSecondary }}>选择左侧内容</Text>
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
                  backdropColor={
                    previewSource || route.key === committed?.destination
                      ? colors.background
                      : undefined
                  }
                  background={
                    Platform.OS === 'android' &&
                    !visible &&
                    (!!previewSource ||
                      (!transition.current.returning &&
                        underlayKeys.includes(route.key)))
                  }
                  active={route.key === activeKey && !isList}
                  exiting={isExiting}
                  reduceMotion={reduceMotion === true}
                  animateEntry={
                    Platform.OS !== 'android' || !transition.current.returning
                  }
                  onExited={finishExit}
                  expand={
                    route.name !== 'user/[id]/index' &&
                    route.name !== 'user/[id]/stream'
                  }
                  transitionSequence={transition.current.sequence}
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
                      descriptors[state.routes[index - 1]?.key]?.options.title
                    }
                  >
                    {descriptor.render()}
                  </AdaptiveScreen>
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
      </TitleTransitionProvider>
    </PaneSelectionContext.Provider>
  );
}

type AnimationEnd = (result: { finished: boolean }) => void;

function startNow(
  animation: Animated.CompositeAnimation,
  onEnd: AnimationEnd,
): () => void {
  animation.start(onEnd);
  return () => animation.stop();
}

/**
 * 新页挂载和排版的那一帧很长。动画若同时开始计时，等画完时已经过去大半，看上去像
 * 直接跳到位。等那一帧画完再动，避免首帧占用动画时间。
 */
function startAfterMount(
  animation: Animated.CompositeAnimation,
  onEnd: AnimationEnd,
): () => void {
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      animation.start(onEnd);
    });
  });
  return () => {
    cancelAnimationFrame(frame);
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
  backdropColor,
  background,
  active,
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
  backdropColor?: string;
  background: boolean;
  active: boolean;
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
  const progress = useRef(new Animated.Value(isEntering ? 0 : 1)).current;
  const [entering, setEntering] = useState(isEntering && !reduceMotion);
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
      setEntering(false);
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    const releaseUpdates = holdQueryUpdates();
    const settle = () => {
      releaseUpdates();
      setEntering(false);
    };
    const fallback = setTimeout(settle, 1500);
    const stop = (
      Platform.OS === 'android' && !twoPane ? startAfterMount : startNow
    )(animation, settle);
    return () => {
      clearTimeout(fallback);
      stop();
      settle();
      progress.setValue(1);
    };
  }, [
    active,
    twoPane,
    animateEntry,
    exiting,
    progress,
    reduceMotion,
    transitionSequence,
    visible,
  ]);
  useLayoutEffect(() => {
    if (!exiting || predictiveExit) return;
    progress.stopAnimation();
    progress.setValue(1);
    if (reduceMotion) {
      onExited(routeKey);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) onExited(routeKey);
    });
    return () => animation.stop();
  }, [exiting, onExited, predictiveExit, progress, reduceMotion, routeKey]);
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
      routeKey,
      twoPane,
      windowInsets,
      fixedHeaderEntryProgress: expand ? undefined : progress,
    }),
    [
      frame.width,
      frame.height,
      routeKey,
      twoPane,
      windowInsets,
      expand,
      progress,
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
      pointerEvents={visible && !exiting ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible || exiting}
      importantForAccessibility={
        visible && !exiting ? 'auto' : 'no-hide-descendants'
      }
      style={[
        styles.route,
        frame,
        // Mask the older route through the margins of a shrinking destination.
        {
          opacity: visible || background ? 1 : 0,
          backgroundColor: backdropColor,
        },
      ]}
    >
      <Animated.View
        testID={`${testID}-transition`}
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: exiting
              ? progress
              : (hasTitleTransition && Platform.OS !== 'android') || useGlass
                ? 1
                : progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [Platform.OS === 'android' ? 0.05 : 0.15, 1],
                  }),
            ...(expand && !hasTitleTransition && !exiting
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
        <PaneProvider pane={value} visible={visible && !predictiveExit}>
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
        </PaneProvider>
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
  // Native owns this surface's scale, exit translation and rounded outline during Back.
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
  empty: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
