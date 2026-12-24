import { FlashList, type FlashListRef } from '@shopify/flash-list';
import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { BlurView } from 'expo-blur';
import { useLocalSearchParams } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import React, {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import PagerView, {
  type PagerViewOnPageScrollEvent,
  type PagerViewRef,
} from 'react-native-pager-view';
import Animated, {
  Extrapolate,
  interpolate,
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useEvent,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
// 使用 @ 别名导入组件
import {
  FEED_URLS,
  type FeedItem,
  getContentCollectionMetadata,
  getContentVoteCount,
  getContentVoteState,
  getFeed,
  type RawFeedItem,
  type RawFeedTarget,
  type ZhihuFeedResponse,
} from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import { CollapsedContentRow } from '@/components/CollapsedContentRow';
import { DailyList } from '@/components/DailyList';
import { FeedCard } from '@/components/FeedCard';
import { GuestBootstrap } from '@/components/GuestBootstrap';
import { HotCard, type HotItem } from '@/components/HotCard';
import {
  getBottomSlot,
  getBottomSlotActiveness,
  getBottomSlotPosition,
  isPassingBottomSlot,
} from '@/components/home/bottomIndicator';
import {
  GlassTopNavigation,
  type GlassTopNavigationProps,
} from '@/components/home/GlassTopNavigation';
import { NativeHomeNavigation } from '@/components/home/NativeHomeNavigation';
import { isPageSelectionCurrent } from '@/components/home/pagerSelection';
import {
  getHomeNavigationMetrics,
  ScrollableNavigationRow,
} from '@/components/home/ScrollableNavigationRow';
import { useHomeTabPress } from '@/components/home/useHomeTabPress';
import { Icon, type IconName } from '@/components/icons/Icon';
import { ListFooter } from '@/components/ListFooter';
import { PullToRefresh } from '@/components/PullToRefresh';
import { QueryErrorView } from '@/components/QueryErrorView';
import { ActiveScreenTracker } from '@/components/ReadReports';
import { RecentMoments } from '@/components/RecentMoments';
import { TabBarExpandOnScrollUp } from '@/components/TabBarExpandOnScrollUp';
import { Text, useThemeColor, View } from '@/components/Themed';
import { ThemedLoadingIndicator } from '@/components/ThemedLoadingIndicator';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { iconSize } from '@/constants/iconSize';
import { NativeGlassStackContext } from '@/features/adaptive-layout/NativeBackProvider';
import {
  usePaneDimensions,
  useSettledPaneActive,
} from '@/features/adaptive-layout/PaneContext';
import { trace, traceOpenMark } from '@/features/diagnostics/tapTrace';
import { hasReusableAnswerDetail } from '@/features/rich-content';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useCollapsibleChromeScroll } from '@/hooks/useCollapsibleChromeScroll';
import { useContentListFilter } from '@/hooks/useContentListFilter';
import { useEndReachedPagination } from '@/hooks/useEndReachedPagination';
import { useFeedPageReadTouch } from '@/hooks/useFeedPageReadTouch';
import { useFeedReadTouchOnPass } from '@/hooks/useFeedReadTouchOnPass';
import { useGuestBootstrap } from '@/hooks/useGuestBootstrap';
import { useListEndPadding } from '@/hooks/useListEndPadding';
import {
  useListPreload,
  useListPreloadEnabled,
  useLoadMoreNearEnd,
} from '@/hooks/useListPreload';
import { usePageQueue } from '@/hooks/usePageQueue';
import { useRecommendFeedback } from '@/hooks/useRecommendFeedback';
import { useScopedAsyncValue } from '@/hooks/useScopedAsyncValue';
import {
  type FeedCacheContext,
  feedCacheRepository,
} from '@/storage/feedCacheRepository';
import {
  type FeedExposureContext,
  feedExposureRepository,
} from '@/storage/feedExposureRepository';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { getTargetFilterMetadata } from '@/utils/contentFilterSignals';
import {
  actionTextNamesAuthor,
  formatFeedActionText,
  getNamedActor,
} from '@/utils/feedActionText';
import {
  FEED_DRAW_DISTANCE,
  getFeedCardLayoutType,
} from '@/utils/feedCardLayout';
import { supportsLocalFeedDedup } from '@/utils/feedDedup';
import { type FilteredListItem, isCollapsedGroup } from '@/utils/feedFilter';
import {
  type FeedContentIdentity,
  getFeedContentIdentity,
  getFeedContentKey,
  getInMemoryFeedKey,
} from '@/utils/feedIdentity';
import {
  getFeedNextUrl,
  getFeedRequestUrl,
  getNextUnvisitedFeedPage,
} from '@/utils/feedPagination';
import {
  createFeedReadTouchBatch,
  type FeedReadTouchBatch,
  getPassedReadTouchBatches,
  indexFeedPageCards,
} from '@/utils/feedReadTouch';
import { ImpactFeedbackStyle, impactAsync } from '@/utils/haptics';
import { resolveLocalAccountKey } from '@/utils/localAccount';
import type { PageQueue } from '@/utils/pageQueue';
import {
  RECOMMEND_QUEUE_DEPTH,
  recommendPageKey,
  shouldRelayRecommendations,
} from '@/utils/parallelPaging';
import { FLOATING_HEADER_GAP } from '@/utils/pullIndicator';
import { refreshInfiniteQuery, shouldRetryQuery } from '@/utils/query';
import { hasAdPromotion, parseRecommendData } from '@/utils/recommendFeed';
import { scrollListToTop } from '@/utils/scrollListToTop';
import ProfileScreen from './profile';
import PublishScreen from './publish';

// 统一的所有可滑动的页面索引
// 0: 关注, 1: 推荐, 2: 热榜, 3: 日报, 4: 发布, 5: 我的
const TABS = [
  'following',
  'recommend',
  'local',
  'hot',
  'daily',
  'publish',
  'profile',
] as const;
type TabType = (typeof TABS)[number];
type FeedTabType = keyof typeof FEED_URLS;
type FeedListItem = FilteredListItem<FeedItem | HotItem>;
interface FeedPage {
  items: Array<FeedItem | HotItem>;
  nextUrl: string | null;
  readTouchBatch: FeedReadTouchBatch | null;
}
const AUTO_HIDE_NAV_TABS: readonly TabType[] = [
  'following',
  'recommend',
  'local',
  'hot',
  'daily',
];
const TOP_NAV_HEIGHT = 50;
const BOTTOM_NAV_HEIGHT = 64;
const PAGE_PRELOAD_DELAY_MS = 3000;
const BOTTOM_TAB_BUTTON_HEIGHT = 44;
/**
 * 底部按钮只有胶囊大小（44dp 高、比格子窄 20dp），格子四周各留 10dp。
 * 不扩展的话，点在栏的上下沿或两个按钮之间没有反应，要挪一下再点。
 */
const BOTTOM_TAB_HIT_SLOP = {
  top: (BOTTOM_NAV_HEIGHT - BOTTOM_TAB_BUTTON_HEIGHT) / 2,
  bottom: (BOTTOM_NAV_HEIGHT - BOTTOM_TAB_BUTTON_HEIGHT) / 2,
  left: 10,
  right: 10,
};
const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);
const AnimatedFlashList = Animated.createAnimatedComponent(
  FlashList,
) as typeof FlashList;

function isTabType(value: string): value is TabType {
  return (TABS as readonly string[]).includes(value);
}

interface TabListHandle {
  scrollToTop: () => void;
  refresh?: () => void;
}

interface FeedListHandle extends TabListHandle {
  refresh: () => void;
}

// 隐藏模式下被过滤项不占行，一页内容可能所剩无几甚至为空——列表不足一屏时
// 用户无法滚动，onEndReached 不会再触发，列表就此卡住。故在该模式下主动补页
// 直到攒够 MIN_RENDERABLE_ITEMS 行；同时用 MAX_AUTO_FETCH_ROUNDS 限制单轮
// 刷新内的补页次数，避免高过滤率下无节制连续请求。触顶后由 footer 给出提示。
// 折叠模式下过滤项仍占一行，不需要补页。
const MIN_RENDERABLE_ITEMS = 8;
const MAX_AUTO_FETCH_ROUNDS = 3;
const MIN_REFRESH_INDICATOR_MS = 500;

/** 首页很大，重算一遍不便宜：等新页滑到位再停下来，不挡在打开动画前面。 */
export default function HomeScreen() {
  const isFocused = useSettledPaneActive();
  return <HomeContent isFocused={isFocused} />;
}

const HomeContent = React.memo(function HomeContent({
  isFocused,
}: {
  isFocused: boolean;
}) {
  traceOpenMark('首页');
  const { width: paneWidth } = usePaneDimensions();

  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { visibleTabs, defaultTab, localCityName, useNativeIOSBottomTabs } =
    useSettingsStore(
      useShallow((state) => ({
        visibleTabs: state.visibleTabs,
        defaultTab: state.defaultTab,
        localCityName: state.localCityName,
        useNativeIOSBottomTabs: state.useNativeIOSBottomTabs,
      })),
    );
  const nativeIOSBottomTabs = Platform.OS === 'ios' && useNativeIOSBottomTabs;

  const nativeHome =
    React.useContext(NativeGlassStackContext) && nativeIOSBottomTabs;
  const headerHeight = React.useContext(HeaderHeightContext);
  // The tab's safe area can already include the translucent navigation bar.
  const contentTop = nativeHome
    ? Math.max(headerHeight ?? 0, insets.top) + 4
    : insets.top + TOP_NAV_HEIGHT + 10;
  const [searchActive, setSearchActive] = useState(false);

  // 动态过滤 Tabs
  const currentTabs = useMemo<TabType[]>(() => {
    const configuredTabs = TABS.filter((tab) => {
      if (tab === 'profile') return true;
      return visibleTabs.includes(tab);
    });
    const tabs = nativeIOSBottomTabs
      ? configuredTabs.filter((tab) => !['publish', 'profile'].includes(tab))
      : configuredTabs;
    return tabs.length > 0 ? tabs : ['recommend'];
  }, [nativeIOSBottomTabs, visibleTabs]);

  const homeTabs = useMemo(() => {
    return currentTabs.filter((t) => !['publish', 'profile'].includes(t));
  }, [currentTabs]);
  const homeTabsCount = homeTabs.length;

  const bottomIconsCount =
    (homeTabsCount > 0 ? 1 : 0) +
    (currentTabs.includes('publish') ? 1 : 0) +
    (currentTabs.includes('profile') ? 1 : 0);
  const {
    topInset,
    bottomViewportWidth: containerWidth,
    bottomContentWidth,
    bottomItemWidth,
    bottomButtonWidth: bottomCapsuleWidth,
  } = getHomeNavigationMetrics(paneWidth, bottomIconsCount);

  // 计算初始页码
  const initialPageIndex = useMemo(() => {
    // 优先考虑 URL 参数中的 tab
    if (params.tab && isTabType(params.tab)) {
      const idx = currentTabs.indexOf(params.tab);
      if (idx >= 0) return idx;
    }
    const idx = currentTabs.indexOf(defaultTab);
    return Math.max(idx, 0);
  }, [currentTabs, defaultTab, params.tab]);

  // 核心状态：共享滚动位置
  const scrollX = useSharedValue(initialPageIndex);
  const topNavOffset = useSharedValue(0);
  const bottomNavOffset = useSharedValue(0);
  const pagerRef = useRef<PagerViewRef>(null);
  const pagerGesture = useMemo(() => Gesture.Native(), []);
  const [recentMomentsInteracting, setRecentMomentsInteracting] =
    useState(false);
  const handleRecentMomentsInteractionChange = useCallback(
    (interacting: boolean) => {
      // Send the native command at touch-down, before horizontal dragging starts.
      pagerRef.current?.setScrollEnabled(!interacting);
      setRecentMomentsInteracting(interacting);
    },
    [],
  );
  const pageScrollHandler = useEvent<PagerViewOnPageScrollEvent>(
    (event) => {
      'worklet';
      if (event.eventName.endsWith('onPageScroll')) {
        scrollX.value = event.position + event.offset;
        topNavOffset.value = 0;
        bottomNavOffset.value = 0;
      }
    },
    ['onPageScroll'],
  );
  const isSignedIn = useAuthStore((state) => Boolean(state.cookies));

  const tintColor = useThemeColor({}, 'link');
  const secondaryTextColor = useThemeColor({}, 'textSecondary');
  const navigationBorderColor = useThemeColor({}, 'contentBorder');
  const indicatorBgColor = useThemeColor({}, 'primary_26');
  const [currentPage, setCurrentPage] = useState(initialPageIndex);
  const [pagerSettled, setPagerSettled] = useState(true);
  const { ready: guestCookieReady, attempt: guestBootstrapAttempt } =
    useGuestBootstrap(!isSignedIn);

  // 懒加载 Tab 标签页记录：仅在访问过的 Tab 渲染对应组件，避免冷启动时并发请求所有 Tab 的接口
  const [visitedPages, setVisitedPages] = useState<Set<number>>(
    () => new Set([initialPageIndex]),
  );

  // 记录离开首页区域前停留的分区，供从「发布」「我的」返回时定位
  const lastHomePageRef = useRef(
    initialPageIndex < homeTabsCount ? initialPageIndex : 0,
  );
  // 原生 Pager 所在或正前往的页。currentPage 要等首页重渲染后才更新，翻页后
  // 半秒多内连点按钮会读到旧页码，把切换误判成重复点击当前项。点击逻辑只读它。
  const pagerPageRef = useRef(initialPageIndex);
  // setPage 发出、还没确认到达的目标页，用来丢弃迟到的旧 onPageSelected
  const pendingPageRef = useRef<number | null>(null);
  // 诊断：pager 真正选中的页、滚动状态、React 渲染的页
  const selectedPageRef = useRef(initialPageIndex);
  const scrollStateRef = useRef('idle');
  const renderedPageRef = useRef(currentPage);
  renderedPageRef.current = currentPage;
  const describePager = useCallback(
    () =>
      `记录页=${pagerPageRef.current} 选中页=${selectedPageRef.current} 渲染页=${renderedPageRef.current} 位置=${scrollX.value.toFixed(2)} 状态=${scrollStateRef.current}`,
    [scrollX],
  );
  // 「首页」和「我的」之间直接跳转会经过「发布」，它只是路过，不该亮。
  const passingPublish = useSharedValue(0);
  const setPassingPublish = useCallback(
    (target: number | null) => {
      const slot = getBottomSlot(currentTabs, currentTabs.indexOf('publish'));
      const position = getBottomSlotPosition(currentTabs, scrollX.value);
      const passing =
        target !== null &&
        isPassingBottomSlot(position, getBottomSlot(currentTabs, target), slot)
          ? 1
          : 0;
      // 胶囊已经压在它上面时才需要过渡，否则会先亮一下。
      passingPublish.value =
        getBottomSlotActiveness(position, slot) > 0
          ? withTiming(passing, { duration: 120 })
          : passing;
    },
    [currentTabs, passingPublish, scrollX],
  );
  const goToPage = useCallback(
    (page: number, source: string) => {
      trace(`setPage →${page}（${source}）前：${describePager()}`);
      setPassingPublish(page);
      pagerPageRef.current = page;
      pendingPageRef.current = page;
      pagerRef.current?.setPage(page);
      setTimeout(() => {
        if (pagerPageRef.current !== page) return;
        if (Math.abs(scrollX.value - page) < 0.01) return;
        trace(`⚠ setPage →${page} 800ms 后未到位：${describePager()}`);
      }, 800);
    },
    [describePager, scrollX, setPassingPublish],
  );

  useEffect(() => {
    setVisitedPages((prev) => {
      if (prev.has(currentPage)) return prev;
      trace(`首次渲染第 ${currentPage} 页`);
      const next = new Set(prev);
      next.add(currentPage);
      return next;
    });
  }, [currentPage]);

  // 「我的」要近一秒才建得出来，还要等两个请求。首页停稳后趁空闲先建好它和
  // 途经的「发布」，第一次滑过去就是现成的；不抢首页刚打开的那几秒。
  useEffect(() => {
    if (!isFocused) return;
    let idle: number | undefined;
    const timer = setTimeout(() => {
      idle = requestIdleCallback(() =>
        // 建到一半有触摸进来就先让路。
        startTransition(() =>
          setVisitedPages((prev) => {
            const pages = currentTabs.flatMap((tab, index) =>
              (tab === 'publish' || tab === 'profile') && !prev.has(index)
                ? [index]
                : [],
            );
            return pages.length > 0 ? new Set([...prev, ...pages]) : prev;
          }),
        ),
      );
    }, PAGE_PRELOAD_DELAY_MS);
    return () => {
      clearTimeout(timer);
      if (idle !== undefined) cancelIdleCallback(idle);
    };
  }, [currentTabs, isFocused]);

  useEffect(() => {
    if (currentPage < homeTabsCount) {
      lastHomePageRef.current = currentPage;
    }
  }, [currentPage, homeTabsCount]);

  // 监听 params.tab 变化并切换页面
  useEffect(() => {
    if (params.tab && isTabType(params.tab)) {
      const idx = currentTabs.indexOf(params.tab);
      if (idx >= 0) {
        goToPage(idx, `路由参数 tab=${params.tab}`);
        setCurrentPage(idx);
      }
    }
  }, [params.tab, currentTabs, goToPage]);

  const [scrolledTabs, setScrolledTabs] = useState<Record<number, boolean>>({});
  const listRefs = useRef<Array<TabListHandle | null>>([]);

  const showChrome = useCallback(() => {
    topNavOffset.value = 0;
    bottomNavOffset.value = 0;
  }, [bottomNavOffset, topNavOffset]);

  const commitPage = useCallback(
    (page: number) => {
      if (pendingPageRef.current === page) pendingPageRef.current = null;
      const changed = pagerPageRef.current !== page || currentPage !== page;
      pagerPageRef.current = page;
      if (page < homeTabsCount) lastHomePageRef.current = page;
      if (!changed) return;
      showChrome();
      setCurrentPage(page);
    },
    [currentPage, homeTabsCount, showChrome],
  );

  const handleRefreshStateChange = useCallback(
    (pageIndex: number, isRefreshing: boolean) => {
      if (isRefreshing && pageIndex === currentPage) {
        showChrome();
      }
    },
    [currentPage, showChrome],
  );

  const handleScrolledChange = useCallback(
    (pageIndex: number, scrolled: boolean) => {
      setScrolledTabs((prev) => {
        const currentlyScrolled = prev[pageIndex] || false;
        if (currentlyScrolled === scrolled) return prev;
        return { ...prev, [pageIndex]: scrolled };
      });
    },
    [],
  );

  const handleHomeTabPress = useCallback(() => {
    const page = pagerPageRef.current;
    const isAtHome = page < homeTabsCount;

    if (isAtHome) {
      trace(
        `首页键：已在首页第 ${page} 页，${scrolledTabs[page] ? '回顶部' : '刷新'}，${describePager()}`,
      );
      if (scrolledTabs[page]) {
        // 如果已经在首页 Tab 且已滚动，则置顶
        listRefs.current[page]?.scrollToTop();
      } else {
        // 在顶部时，刷新当前 tab 的内容
        listRefs.current[page]?.refresh?.();
        return true;
      }
    } else {
      // 如果不在首页 Tab（如发布或我的页面），则回到离开前停留的分区
      // clamp 兜底：Tab 配置变化后，记录的索引可能已越界
      const targetPage = Math.min(
        Math.max(lastHomePageRef.current, 0),
        Math.max(homeTabsCount - 1, 0),
      );
      goToPage(targetPage, '首页键回首页');
    }
    return false;
  }, [describePager, goToPage, homeTabsCount, scrolledTabs]);

  // 原生底栏点击没有系统触感，刷新也不经过下拉手势，这里补一次触感反馈。
  // 第一次点击只收起搜索时不经过这里，保持无触感。
  const handleNativeHomeTabReselect = useCallback(() => {
    if (handleHomeTabPress()) void impactAsync(ImpactFeedbackStyle.Light);
  }, [handleHomeTabPress]);

  useHomeTabPress(
    nativeIOSBottomTabs && isFocused,
    searchActive,
    setSearchActive,
    handleNativeHomeTabReselect,
  );

  const handleTabPress = useCallback(
    (index: number) => {
      if (pagerPageRef.current === index) {
        trace(`⚠ 点第 ${index} 页：视为重复点击，${describePager()}`);
        // 只有首页的分区再点一次要刷新或回到顶部；「发布」「我的」停在原处。
        if (index < homeTabsCount) handleHomeTabPress();
        return;
      }
      goToPage(index, `点第 ${index} 页`);
    },
    [describePager, goToPage, handleHomeTabPress, homeTabsCount],
  );

  // 顶部导航栏动画样式
  const topNavAnimStyle = useAnimatedStyle(() => {
    if (homeTabsCount === 0) {
      return {
        opacity: 0,
        transform: [{ translateY: -100 }],
        pointerEvents: 'none',
      };
    }
    const fadeStart = homeTabsCount - 1;
    const fadeEnd = homeTabsCount;
    const opacity = interpolate(
      scrollX.value,
      [fadeStart, fadeEnd],
      [1, 0],
      Extrapolate.CLAMP,
    );
    const translateY = interpolate(
      scrollX.value,
      [fadeStart, fadeEnd],
      [0, -100],
      Extrapolate.CLAMP,
    );
    const hideDistance = insets.top + TOP_NAV_HEIGHT;
    const visibility = 1 - topNavOffset.value / hideDistance;
    return {
      opacity: opacity * visibility,
      transform: [{ translateY: translateY - topNavOffset.value }],
      pointerEvents:
        scrollX.value > fadeStart + 0.5 || visibility <= 0 ? 'none' : 'auto',
    };
  });

  // 玻璃模式顶部导航栏动画样式（主要通过 translateY 位移隐藏，避免中间透明度破坏原生玻璃折射上下文）
  const topGlassNavAnimStyle = useAnimatedStyle(() => {
    if (homeTabsCount === 0) {
      return {
        transform: [{ translateY: -120 }],
        pointerEvents: 'none',
      };
    }
    const fadeStart = homeTabsCount - 1;
    const fadeEnd = homeTabsCount;
    const translateY = interpolate(
      scrollX.value,
      [fadeStart, fadeEnd],
      [0, -120],
      Extrapolate.CLAMP,
    );
    const hideDistance = insets.top + TOP_NAV_HEIGHT;
    const isHidden =
      topNavOffset.value >= hideDistance || scrollX.value > fadeStart + 0.5;
    return {
      transform: [{ translateY: translateY - topNavOffset.value }],
      pointerEvents: isHidden ? 'none' : 'auto',
    };
  });

  const barTouchRef = useRef<{
    x: number;
    y: number;
    t: number;
    max: number;
  } | null>(null);
  useAnimatedReaction(
    () => {
      const visibility =
        1 - bottomNavOffset.value / (insets.bottom + BOTTOM_NAV_HEIGHT);
      return visibility <= 0
        ? '隐藏(不可点)'
        : visibility < 1
          ? '半隐藏'
          : '显示';
    },
    (state, previous) => {
      if (previous !== null && state !== previous)
        runOnJS(trace)(`底栏 ${state}`);
    },
  );
  const bottomNavAnimStyle = useAnimatedStyle(() => {
    const hideDistance = insets.bottom + BOTTOM_NAV_HEIGHT;
    const visibility = 1 - bottomNavOffset.value / hideDistance;
    return {
      opacity: visibility,
      transform: [{ translateY: bottomNavOffset.value }],
      pointerEvents: visibility <= 0 ? 'none' : 'auto',
    };
  });

  // 底部导航栏指示器与图标颜色都在 UI 线程上跟着 Pager 滚动位置走。
  // 图标颜色若等 onPageSelected 后的 React 重渲染，会比胶囊慢半拍。
  const bottomSlotPosition = useDerivedValue(
    () => getBottomSlotPosition(currentTabs, scrollX.value),
    [currentTabs],
  );
  const bottomSlotWidth = bottomContentWidth / (bottomIconsCount || 1);
  const bottomIndicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: bottomSlotPosition.value * bottomSlotWidth }],
  }));

  const sections = useMemo<GlassTopNavigationProps>(
    () => ({
      tabs: homeTabs,
      currentPage,
      scrollX,
      topInset,
      insets,
      colorScheme,
      indicatorBgColor,
      tintColor,
      secondaryTextColor,
      localCityName,
      useLiquidGlass: nativeIOSBottomTabs,
      onTabPress: handleTabPress,
    }),
    [
      homeTabs,
      currentPage,
      scrollX,
      topInset,
      insets,
      colorScheme,
      indicatorBgColor,
      tintColor,
      secondaryTextColor,
      localCityName,
      nativeIOSBottomTabs,
      handleTabPress,
    ],
  );

  return (
    <View style={styles.container}>
      {/* 1. 内容 Pager 放在顶部导航之前 */}
      <GestureDetector gesture={pagerGesture}>
        <AnimatedPagerView
          key={`pager-${currentTabs.join('-')}`} // 强制重新渲染
          ref={pagerRef}
          style={styles.pager}
          initialPage={initialPageIndex}
          accessibilityElementsHidden={searchActive}
          pointerEvents={searchActive ? 'none' : 'auto'}
          scrollEnabled={!recentMomentsInteracting && !searchActive}
          onPageScroll={pageScrollHandler}
          onPageScrollStateChanged={(event) => {
            const state = event.nativeEvent.pageScrollState;
            scrollStateRef.current = state;
            trace(`pager ${state} 位置=${scrollX.value.toFixed(2)}`);
            setPagerSettled(state === 'idle');
            // 手指接管后不再有在途的 setPage
            if (state === 'dragging') pendingPageRef.current = null;
            if (state !== 'settling') setPassingPublish(null);
            // 停稳时以实际位置为准，兜底事件丢失或乱序
            if (state === 'idle') commitPage(Math.round(scrollX.value));
          }}
          onPageSelected={(e) => {
            const page = e.nativeEvent.position;
            selectedPageRef.current = page;
            if (
              !isPageSelectionCurrent(
                page,
                pendingPageRef.current,
                scrollX.value,
              )
            ) {
              trace(
                `丢弃迟到的 onPageSelected ${page}（在途目标 ${pendingPageRef.current} 位置=${scrollX.value.toFixed(2)}）`,
              );
              return;
            }
            trace(
              `onPageSelected ${page}（记录页原为 ${pagerPageRef.current}）`,
            );
            commitPage(page);
          }}
        >
          {currentTabs.map((tab, idx) => {
            const isVisited = visitedPages.has(idx);
            return (
              <View
                key={tab}
                style={{ flex: 1, backgroundColor: 'transparent' }}
              >
                {!isVisited ? null : tab === 'daily' ? (
                  <DailyList
                    ref={(element) => {
                      listRefs.current[idx] = element;
                    }}
                    contentTop={contentTop}
                    chrome={{
                      enabled: isFocused && currentPage === idx,
                      topOffset: topNavOffset,
                      bottomOffset: bottomNavOffset,
                      topHideDistance: insets.top + TOP_NAV_HEIGHT,
                      bottomHideDistance: insets.bottom + BOTTOM_NAV_HEIGHT,
                      onScrolledChange: (scrolled) =>
                        handleScrolledChange(idx, scrolled),
                    }}
                    onRefreshStateChange={(isRefreshing) =>
                      handleRefreshStateChange(idx, isRefreshing)
                    }
                  />
                ) : tab === 'publish' ? (
                  <PublishScreen />
                ) : tab === 'profile' ? (
                  <ProfileScreen
                    isActive={isFocused && currentPage === idx && !searchActive}
                    pagerSettled={pagerSettled}
                  />
                ) : (
                  <FeedList
                    ref={(element) => {
                      listRefs.current[idx] = element;
                    }}
                    tab={tab as FeedTabType}
                    isActive={isFocused && currentPage === idx && !searchActive}
                    contentTop={contentTop}
                    guestCookieReady={guestCookieReady}
                    pagerGesture={pagerGesture}
                    onRecentMomentsInteractionChange={
                      handleRecentMomentsInteractionChange
                    }
                    topNavOffset={topNavOffset}
                    bottomNavOffset={bottomNavOffset}
                    topHideDistance={insets.top + TOP_NAV_HEIGHT}
                    bottomHideDistance={insets.bottom + BOTTOM_NAV_HEIGHT}
                    onScrolledChange={(scrolled) =>
                      handleScrolledChange(idx, scrolled)
                    }
                    onRefreshStateChange={(isRefreshing) =>
                      handleRefreshStateChange(idx, isRefreshing)
                    }
                  />
                )}
              </View>
            );
          })}
        </AnimatedPagerView>
      </GestureDetector>

      {nativeIOSBottomTabs ? <TabBarExpandOnScrollUp /> : null}
      {nativeHome ? (
        <NativeHomeNavigation
          sections={sections}
          width={paneWidth}
          active={searchActive}
          setActive={setSearchActive}
        />
      ) : (
        <GlassTopNavigation
          {...sections}
          animStyle={
            nativeIOSBottomTabs ? topGlassNavAnimStyle : topNavAnimStyle
          }
          onSearchPress={() => router.push('/search')}
        />
      )}

      {!nativeIOSBottomTabs && (
        /* 3. 底部悬浮导航栏 (Custom TabBar) */
        <Animated.View
          style={[
            styles.bottomBarContainer,
            { bottom: insets.bottom, width: containerWidth },
            bottomNavAnimStyle,
          ]}
          onTouchStart={(event) => {
            const { pageX, pageY, timestamp } = event.nativeEvent;
            barTouchRef.current = { x: pageX, y: pageY, t: timestamp, max: 0 };
            trace(`底栏 按下 (${Math.round(pageX)},${Math.round(pageY)})`);
          }}
          onTouchMove={(event) => {
            const touch = barTouchRef.current;
            if (!touch) return;
            const { pageX, pageY } = event.nativeEvent;
            touch.max = Math.max(
              touch.max,
              Math.hypot(pageX - touch.x, pageY - touch.y),
            );
          }}
          onTouchEnd={(event) => {
            const touch = barTouchRef.current;
            trace(
              `底栏 抬起 按住${touch ? Math.round(event.nativeEvent.timestamp - touch.t) : '?'}ms 移动${touch ? Math.round(touch.max) : '?'}`,
            );
            barTouchRef.current = null;
          }}
          onTouchCancel={() => {
            trace('底栏 触摸被取消（被原生手势抢走）');
            barTouchRef.current = null;
          }}
        >
          <BlurView
            intensity={130}
            tint={colorScheme === 'dark' ? 'dark' : 'light'}
            style={[
              styles.bottomBlur,
              {
                backgroundColor: Colors[colorScheme].contentOverlayStrong,
                borderColor: navigationBorderColor,
                borderWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            <ScrollableNavigationRow
              testID="home-bottom-navigation"
              contentWidth={bottomContentWidth}
              itemCount={bottomIconsCount}
              itemWidth={bottomCapsuleWidth}
              itemStride={bottomItemWidth}
              itemInset={10}
              progress={bottomSlotPosition}
              contentStyle={styles.bottomNavItems}
            >
              {/* 联动指示器 */}
              <Animated.View
                style={[
                  styles.bottomIndicator,
                  {
                    backgroundColor: indicatorBgColor,
                    width: bottomCapsuleWidth,
                  },
                  bottomIndicatorStyle,
                ]}
              />

              {homeTabsCount > 0 && (
                <BottomTabIcon
                  label="首页"
                  // 当前在首页区域且当前分区已滚动时，按钮变成回到顶部
                  isScrollTop={
                    currentPage < homeTabsCount && scrolledTabs[currentPage]
                  }
                  icon="home"
                  activeIcon="home-filled"
                  active={currentPage < homeTabsCount}
                  slot={0}
                  slotPosition={bottomSlotPosition}
                  onPress={handleHomeTabPress}
                  color={Colors[colorScheme].textSecondary}
                  activeColor={tintColor}
                  width={bottomCapsuleWidth}
                />
              )}

              {currentTabs.includes('publish') && (
                <BottomTabIcon
                  label="发布"
                  icon="plus"
                  activeIcon="circle-plus-filled"
                  active={currentTabs[currentPage] === 'publish'}
                  slot={getBottomSlot(
                    currentTabs,
                    currentTabs.indexOf('publish'),
                  )}
                  slotPosition={bottomSlotPosition}
                  passing={passingPublish}
                  onPress={() => handleTabPress(currentTabs.indexOf('publish'))}
                  color={Colors[colorScheme].textSecondary}
                  activeColor={tintColor}
                  width={bottomCapsuleWidth}
                />
              )}

              {currentTabs.includes('profile') && (
                <BottomTabIcon
                  label="我的"
                  icon="user"
                  activeIcon="user-filled"
                  active={currentTabs[currentPage] === 'profile'}
                  slot={getBottomSlot(
                    currentTabs,
                    currentTabs.indexOf('profile'),
                  )}
                  slotPosition={bottomSlotPosition}
                  onPress={() => handleTabPress(currentTabs.indexOf('profile'))}
                  color={Colors[colorScheme].textSecondary}
                  activeColor={tintColor}
                  width={bottomCapsuleWidth}
                />
              )}
            </ScrollableNavigationRow>
          </BlurView>
        </Animated.View>
      )}
      {guestBootstrapAttempt && (
        <GuestBootstrap
          key={guestBootstrapAttempt.id}
          attempt={guestBootstrapAttempt}
        />
      )}
    </View>
  );
});

function BottomTabIcon({
  label,
  icon,
  activeIcon,
  onPress,
  color,
  activeColor,
  active,
  slot,
  slotPosition,
  passing,
  isScrollTop,
  width,
}: {
  label: string;
  icon: IconName;
  activeIcon: IconName;
  onPress: () => void;
  color: string;
  activeColor: string;
  active?: boolean;
  /** 这个按钮在底部栏中的位置。 */
  slot: number;
  /** 胶囊当前所在位置，以按钮为单位。 */
  slotPosition: SharedValue<number>;
  /** 为 1 时胶囊只是路过，不亮。 */
  passing?: SharedValue<number>;
  isScrollTop?: boolean;
  width?: number;
}) {
  const pressPendingRef = useRef(false);
  // 动画状态
  const scale = useSharedValue(1);

  // 当置顶状态切换时播放动画
  React.useEffect(() => {
    scale.value = withSequence(
      withTiming(0.6, { duration: 150 }),
      withTiming(1, { duration: 150 }),
    );
  }, [scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  // 未选中、选中两套图标叠放，按胶囊离这个按钮的远近交叉淡入淡出，
  // 颜色与胶囊同帧变化。
  const inactiveStyle = useAnimatedStyle(() => ({
    opacity:
      1 - getBottomSlotActiveness(slotPosition.value, slot, passing?.value),
  }));
  const activeStyle = useAnimatedStyle(() => ({
    opacity: getBottomSlotActiveness(slotPosition.value, slot, passing?.value),
  }));

  return (
    <View style={styles.bottomTabItem} className="bg-transparent">
      <BouncyButton
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: Boolean(active) }}
        onPressIn={() => {
          pressPendingRef.current = true;
          trace(`按钮 ${label} pressIn`);
        }}
        onPress={() => {
          pressPendingRef.current = false;
          trace(`按钮 ${label} onPress`);
          onPress();
        }}
        onPressOut={() => {
          trace(`按钮 ${label} pressOut`);
          setTimeout(() => {
            if (!pressPendingRef.current) return;
            pressPendingRef.current = false;
            trace(`按钮 ${label} 没有触发 onPress`);
          }, 80);
        }}
        hitSlop={BOTTOM_TAB_HIT_SLOP}
        style={{
          width: width || 44,
          height: BOTTOM_TAB_BUTTON_HEIGHT,
          borderRadius: 22,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Animated.View
          style={[animatedStyle, { width: iconSize.bar, height: iconSize.bar }]}
        >
          <Animated.View style={[styles.bottomTabIconLayer, inactiveStyle]}>
            <Icon name={icon} size={iconSize.bar} color={color} />
          </Animated.View>
          <Animated.View style={[styles.bottomTabIconLayer, activeStyle]}>
            <Icon
              name={isScrollTop ? 'circle-arrow-up-filled' : activeIcon}
              size={iconSize.bar}
              color={activeColor}
            />
          </Animated.View>
        </Animated.View>
      </BouncyButton>
    </View>
  );
}

// FeedList 组件
const FeedList = React.forwardRef<
  FeedListHandle,
  {
    tab: FeedTabType;
    isActive: boolean;
    contentTop: number;
    guestCookieReady: boolean;
    pagerGesture: ReturnType<typeof Gesture.Native>;
    onRecentMomentsInteractionChange?: (interacting: boolean) => void;
    topNavOffset: SharedValue<number>;
    bottomNavOffset: SharedValue<number>;
    topHideDistance: number;
    bottomHideDistance: number;
    onScrolledChange?: (scrolled: boolean) => void;
    onRefreshStateChange?: (isRefreshing: boolean) => void;
  }
>(
  (
    {
      tab,
      isActive,
      contentTop,
      guestCookieReady,
      pagerGesture,
      onRecentMomentsInteractionChange,
      topNavOffset,
      bottomNavOffset,
      topHideDistance,
      bottomHideDistance,
      onScrolledChange,
      onRefreshStateChange,
    },
    ref,
  ) => {
    const queryClient = useQueryClient();
    const isSignedIn = useAuthStore((state) => Boolean(state.cookies));
    const me = useAuthStore((state) => state.me);
    const {
      enableLocalFeedDedup,
      enableFeedCacheOnLaunch,
      recommendRequestIncludeDesktop,
      recommendRequestIncludeAdInterval,
      recommendRequestAdInterval,
    } = useSettingsStore(
      useShallow((state) => ({
        enableLocalFeedDedup: state.enableLocalFeedDedup,
        enableFeedCacheOnLaunch: state.enableFeedCacheOnLaunch,
        recommendRequestIncludeDesktop: state.recommendRequestIncludeDesktop,
        recommendRequestIncludeAdInterval:
          state.recommendRequestIncludeAdInterval,
        recommendRequestAdInterval: state.recommendRequestAdInterval,
      })),
    );
    const tintColor = useThemeColor({}, 'primary');
    const backgroundColor = useThemeColor({}, 'background');
    const indicatorTrackColor = useThemeColor({}, 'border');
    const [isRefreshing, setIsRefreshing] = useState(false);
    const refreshInFlightRef = useRef(false);

    const localAccountKey = useMemo(
      () => resolveLocalAccountKey(me, isSignedIn),
      [isSignedIn, me],
    );
    const queryAccountKey = localAccountKey ?? 'authenticated-pending';
    const { markUninterested, filterRecommendations } = useRecommendFeedback(
      tab === 'recommend' && isSignedIn ? localAccountKey : null,
    );
    const localDedupEnabled =
      enableLocalFeedDedup &&
      supportsLocalFeedDedup(tab) &&
      localAccountKey !== null;
    const exposureContext = useMemo<FeedExposureContext | null>(() => {
      if (!localAccountKey) return null;
      return { accountKey: localAccountKey, feedType: tab };
    }, [localAccountKey, tab]);
    // 启动缓存只服务推荐流（与设置项「启动时保留推荐流」一致）。
    // 读写两端都由这一个值派生，任一端都不可能再漏判 tab。
    const launchCacheContext = useMemo<FeedCacheContext | null>(() => {
      if (!enableFeedCacheOnLaunch || tab !== 'recommend') return null;
      if (!localAccountKey) return null;
      return { accountKey: localAccountKey, feedType: tab };
    }, [enableFeedCacheOnLaunch, localAccountKey, tab]);

    const { filterEnabled, filterItems, collapsedRowProps, resetCollapsed } =
      useContentListFilter(tab, localAccountKey ?? undefined);

    // 隐藏模式下的自动补页轮次，handleRefresh 时清零
    const autoFetchRounds = useRef(0);
    // 补页预算耗尽（仍有下一页但已停止自动补）——ref 不触发重渲染，
    // 用一个 state 让 footer 能如实告知用户列表为何偏短。
    const [autoFetchExhausted, setAutoFetchExhausted] = useState(false);
    const readExposureKeys = useCallback(
      async (context: FeedExposureContext) => {
        try {
          return await feedExposureRepository.getRecentContentKeys(context);
        } catch {
          console.warn('读取本地 Feed 曝光记录失败');
          return new Set<string>();
        }
      },
      [],
    );
    const {
      value: recentExposureKeys,
      ready: exposureReady,
      setValue: setRecentExposureKeys,
    } = useScopedAsyncValue(
      localDedupEnabled ? exposureContext : null,
      readExposureKeys,
    );
    const readLaunchCache = useCallback(
      async (
        context: FeedCacheContext,
      ): Promise<InfiniteData<FeedPage, string> | null> => {
        try {
          const cached = await feedCacheRepository.getFeedCache<
            FeedItem | HotItem
          >(context);
          return cached && cached.items.length > 0
            ? {
                // Disk cache contains truncated parsed cards, not an API batch.
                pages: [
                  {
                    items: cached.items,
                    nextUrl: cached.nextUrl,
                    readTouchBatch: null,
                  },
                ],
                pageParams: [String(FEED_URLS[tab])],
              }
            : null;
        } catch {
          console.warn('获取启动 Feed 缓存失败');
          return null;
        }
      },
      [tab],
    );
    const { value: initialFeedCache, ready: isCacheCheckDone } =
      useScopedAsyncValue(launchCacheContext, readLaunchCache);

    const exposureTrackingRef = useRef({
      enabled:
        isActive &&
        localDedupEnabled &&
        exposureContext !== null &&
        recentExposureKeys !== null,
      context: exposureContext,
    });
    exposureTrackingRef.current = {
      enabled:
        isActive &&
        localDedupEnabled &&
        exposureContext !== null &&
        recentExposureKeys !== null,
      context: exposureContext,
    };
    const viewabilityConfig = useRef({
      itemVisiblePercentThreshold: 50,
      minimumViewTime: 800,
    }).current;
    // Read feedback while preloading: which loaded page each card came from.
    const readTouchPassRef = useRef<{
      pageOf: Map<FeedItem | HotItem, number>;
      pages: FeedPage[];
      passed: (batches: Array<FeedReadTouchBatch | null | undefined>) => void;
    } | null>(null);
    const onViewableItemsChanged = useRef(
      ({ viewableItems }: { viewableItems: Array<{ item: FeedListItem }> }) => {
        const readTouch = readTouchPassRef.current;
        if (readTouch) {
          // A collapsed row stands where its first card would be.
          const passed = getPassedReadTouchBatches(
            readTouch.pages,
            readTouch.pageOf,
            viewableItems.flatMap(({ item }) =>
              isCollapsedGroup(item) ? item.items.slice(0, 1) : [item],
            ),
          );
          if (passed.length > 0) readTouch.passed(passed);
        }

        const { enabled, context } = exposureTrackingRef.current;
        if (!enabled || !context) return;

        const identities = viewableItems
          .map((viewable) => viewable.item)
          .filter((item): item is FeedItem | HotItem => !isCollapsedGroup(item))
          .map((item) => getFeedContentIdentity(item))
          .filter(
            (identity): identity is FeedContentIdentity => identity !== null,
          );
        if (identities.length > 0) {
          void feedExposureRepository
            .recordExposures(context, identities)
            .catch(() => {
              console.warn('记录本地 Feed 曝光失败');
            });
        }
      },
    ).current;
    const recommendationRequestKey = useMemo(
      () =>
        tab === 'recommend'
          ? {
              includeDesktop: recommendRequestIncludeDesktop,
              includeAdInterval: recommendRequestIncludeAdInterval,
              adInterval: recommendRequestAdInterval,
            }
          : null,
      [
        recommendRequestAdInterval,
        recommendRequestIncludeAdInterval,
        recommendRequestIncludeDesktop,
        tab,
      ],
    );
    const feedQueryKey = useMemo(
      () =>
        ['zhihu-feed', queryAccountKey, tab, recommendationRequestKey] as const,
      [queryAccountKey, recommendationRequestKey, tab],
    );
    const isGuestRecommend = tab === 'recommend' && !isSignedIn;
    const parallelPaging = useSettingsStore(
      (state) => state.enableParallelPaging,
    );
    const listPreloadEnabled = useListPreloadEnabled();
    // 多页同时加载: recommendation pages are requested ahead of the list and
    // handed over when the list asks for them; only without 列表预加载.
    const queueRecommendations = shouldRelayRecommendations({
      parallelPaging,
      listPreload: listPreloadEnabled,
      tab,
      guest: isGuestRecommend,
    });
    const {
      data,
      fetchNextPage: fetchNextFeedPage,
      hasNextPage,
      isFetchingNextPage,
      isFetching,
      isFetchNextPageError,
      isLoading: isFeedLoading,
      isPending,
      isPaused,
      isError,
      error: feedError,
      isRefetching,
      refetch,
    } = useInfiniteQuery({
      queryKey: feedQueryKey,
      queryFn: async ({ pageParam = FEED_URLS[tab], signal }) => {
        const sessionVersion = getAuthSessionVersion();
        const requestUrl = getFeedRequestUrl(
          pageParam,
          FEED_URLS[tab],
          refreshInFlightRef.current,
        );
        const isInitialUrl = pageParam === FEED_URLS[tab];
        const data = queueRecommendations
          ? await recommendQueue.take(requestUrl, signal)
          : await getFeed(requestUrl, { signal });
        if (sessionVersion !== getAuthSessionVersion())
          throw new Error('登录状态已改变');
        const rawItems = data.data || [];
        seedAnswerDetailsFromFeed(queryClient, rawItems);
        let items: Array<FeedItem | HotItem>;
        if (tab === 'following')
          items = rawItems
            .map((item: RawFeedItem) => parseFollowingData(item))
            .filter(Boolean) as FeedItem[];
        else if (tab === 'recommend' || tab === 'local')
          items = rawItems
            .map((item: RawFeedItem) => parseRecommendData(item))
            .filter(Boolean) as FeedItem[];
        else
          items = rawItems.map((item: RawFeedItem, index: number) =>
            parseHotData(item, index),
          );

        const nextUrl = getFeedNextUrl(data.paging);
        if (tab === 'recommend') items = filterRecommendations(items);

        if (launchCacheContext && isInitialUrl && items.length > 0) {
          void feedCacheRepository
            .saveFeedCache(launchCacheContext, items, nextUrl)
            .catch(() => console.warn('保存启动 Feed 缓存失败'));
        }

        return {
          items,
          nextUrl,
          readTouchBatch: createFeedReadTouchBatch(rawItems, sessionVersion),
        };
      },
      initialPageParam: FEED_URLS[tab],
      getNextPageParam: (lastPage, _pages, _lastPageParam, pageParams) =>
        getNextUnvisitedFeedPage(lastPage.nextUrl, pageParams),
      // Guest recommendations already try both the App endpoint and the Web
      // compatibility endpoint. Retrying the whole pair here can otherwise
      // keep an empty screen loading for up to a minute (2 endpoints x 3 runs).
      retry: isGuestRecommend ? false : shouldRetryQuery,
      retryOnMount: !isGuestRecommend,
      initialData: initialFeedCache
        ? () => ({
            ...initialFeedCache,
            pages: initialFeedCache.pages.map((page) => ({
              ...page,
              items: filterRecommendations(page.items),
            })),
          })
        : undefined,
      staleTime: launchCacheContext && initialFeedCache ? 5 * 60 * 1000 : 0,
      enabled:
        (isSignedIn || guestCookieReady) &&
        (!localDedupEnabled || exposureReady) &&
        (!launchCacheContext || isCacheCheckDone),
    });
    const isLoading =
      isFeedLoading ||
      (isPending && isPaused) ||
      (!isSignedIn && !guestCookieReady);
    const ringWhenEmpty = isLoading || isRefetching;
    // The queue follows the list's data, so a first page restored from the
    // launch cache starts the relay too. The query function above only runs
    // after this render, once the queue exists.
    // Annotated: the query function's type would otherwise depend on itself.
    const recommendQueue: PageQueue<ZhihuFeedResponse> = usePageQueue(
      {
        fetchPage: (url, signal) => getFeed(url, { signal }),
        // A page queued under another account session is never handed over.
        key: (url) => `${getAuthSessionVersion()}|${recommendPageKey(url)}`,
        depth: RECOMMEND_QUEUE_DEPTH,
      },
      {
        // Only the list on screen prefetches; a copy kept mounted under
        // another screen would double every request.
        enabled: queueRecommendations && isActive,
        nextUrl:
          getNextUnvisitedFeedPage(
            data?.pages.at(-1)?.nextUrl ?? null,
            data?.pageParams ?? [],
          ) ?? null,
      },
    );
    // Preloading requests pages screens ahead of the reader, so a page is
    // reported read once the reader scrolls past it, not when the next is
    // requested.
    const activeRef = useRef(false);
    const fetchNextPage = useFeedPageReadTouch(
      feedQueryKey,
      fetchNextFeedPage,
      isActive && !isRefreshing,
      activeRef,
      listPreloadEnabled,
    );
    const passedReadTouch = useFeedReadTouchOnPass(
      feedQueryKey,
      listPreloadEnabled && isActive && !isRefreshing,
      activeRef,
    );
    const readTouchPages = useMemo(() => {
      const pages = (data?.pages ?? []) as FeedPage[];
      return { pages, pageOf: indexFeedPageCards(pages) };
    }, [data]);
    readTouchPassRef.current = listPreloadEnabled
      ? { ...readTouchPages, passed: passedReadTouch }
      : null;
    const cancelPendingIntentRef = useRef<() => void>(() => {});

    const handleRefresh = useCallback(async () => {
      if (refreshInFlightRef.current) return;

      cancelPendingIntentRef.current();
      refreshInFlightRef.current = true;
      // The relay queue is left alone: a refresh keeps the old pages until it
      // succeeds, so a failed one still needs the page already requested, and
      // a successful one names a new next page, which aborts the old request.
      const startedAt = Date.now();
      setIsRefreshing(true);
      onRefreshStateChange?.(true);
      // 刷新即重置折叠展开状态（计划要求展开不持久化）
      resetCollapsed();
      // 新一轮刷新重新计算补页预算
      autoFetchRounds.current = 0;
      setAutoFetchExhausted(false);
      try {
        if (localDedupEnabled && exposureContext) {
          try {
            const keys =
              await feedExposureRepository.getRecentContentKeys(
                exposureContext,
              );
            setRecentExposureKeys(keys);
          } catch {
            console.warn('刷新本地 Feed 曝光记录失败');
          }
        }
        const initialParam =
          tab === 'local' ? 'zhihu://local-feed' : FEED_URLS[tab];
        await refreshInfiniteQuery(
          queryClient,
          feedQueryKey,
          refetch,
          initialParam,
        );
      } catch (_e) {
      } finally {
        const remaining = MIN_REFRESH_INDICATOR_MS - (Date.now() - startedAt);
        if (remaining > 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, remaining));
        }
        setIsRefreshing(false);
        onRefreshStateChange?.(false);
        refreshInFlightRef.current = false;
      }
    }, [
      exposureContext,
      localDedupEnabled,
      onRefreshStateChange,
      queryClient,
      feedQueryKey,
      refetch,
      setRecentExposureKeys,
      tab,
      resetCollapsed,
    ]);

    const flattenedData = useMemo(() => {
      const all = data?.pages.flatMap((page) => page.items) ?? [];
      const seen = new Set<string>();
      const deduped: (FeedItem | HotItem)[] = [];
      for (const item of all) {
        const inMemoryKey = getInMemoryFeedKey(item);
        if (!inMemoryKey || seen.has(inMemoryKey)) continue;
        seen.add(inMemoryKey);

        const persistentKey = getFeedContentKey(item);
        if (
          localDedupEnabled &&
          persistentKey &&
          recentExposureKeys?.has(persistentKey)
        ) {
          continue;
        }
        deduped.push(item);
      }

      return filterItems(
        deduped,
        (item) => ('type' in item ? item : undefined),
        (item) => getInMemoryFeedKey(item) || item.id,
      );
    }, [data, localDedupEnabled, recentExposureKeys, filterItems]);

    const flashListRef = useRef<FlashListRef<FeedListItem>>(null);
    const listPreload = useListPreload(0.5);

    const currentCursor =
      data?.pages.at(-1)?.nextUrl ?? (data?.pages.length || 0);
    const isBusy = isFetching || isRefreshing || refreshInFlightRef.current;
    const {
      handleEndReached,
      isPendingIntent,
      needsScroll,
      cancelPendingIntent,
    } = useEndReachedPagination({
      isActive,
      hasNextPage: Boolean(hasNextPage),
      isFetchNextPageError,
      isBusy,
      cursor: currentCursor,
      onFetchNextPage: fetchNextPage,
      itemCount: flattenedData.length,
      isAutoFetching:
        (filterEnabled || localDedupEnabled) &&
        flattenedData.length < MIN_RENDERABLE_ITEMS,
      listRef: flashListRef,
      endReachedThreshold: listPreload.onEndReachedThreshold,
    });
    cancelPendingIntentRef.current = cancelPendingIntent;
    useLoadMoreNearEnd({
      enabled: listPreloadEnabled,
      active: isActive,
      listRef: flashListRef,
      threshold: listPreload.onEndReachedThreshold,
      loading: isBusy,
      loadMore: handleEndReached,
    });

    const listEnd = useListEndPadding({
      hideDistance: bottomHideDistance,
      clear: 120,
      // 「重新加载」和「点击继续加载」要点得到。
      // 补页用完的标记到下次刷新才清，内容多了按钮就不再显示，要一起看条数。
      keepClear:
        isFetchNextPageError ||
        (hasNextPage &&
          autoFetchExhausted &&
          flattenedData.length <= MIN_RENDERABLE_ITEMS),
    });
    const scrollHandler = useCollapsibleChromeScroll({
      enabled: isActive && AUTO_HIDE_NAV_TABS.includes(tab),
      topOffset: topNavOffset,
      bottomOffset: bottomNavOffset,
      topHideDistance,
      bottomHideDistance,
      onScrolledChange,
    });

    // 过滤开启下，列表可能因大量过滤/折叠短到无法滚动，onEndReached 就此失效。
    // 这里主动补页把可渲染行数补到 MIN_RENDERABLE_ITEMS，并以
    // MAX_AUTO_FETCH_ROUNDS 封顶，避免高过滤率下无节制连续请求。
    useEffect(() => {
      if (!isActive || (!filterEnabled && !localDedupEnabled)) return;
      if (!hasNextPage || isFetching || isRefreshing || isFetchNextPageError)
        return;
      if (flattenedData.length >= MIN_RENDERABLE_ITEMS) return;
      if (autoFetchRounds.current >= MAX_AUTO_FETCH_ROUNDS) {
        // 相同值的 setState 会被 React bail out，不会造成循环
        setAutoFetchExhausted(true);
        return;
      }
      autoFetchRounds.current += 1;
      void fetchNextPage();
    }, [
      isActive,
      localDedupEnabled,
      isRefreshing,
      isFetching,
      isFetchNextPageError,
      filterEnabled,
      flattenedData.length,
      hasNextPage,
      fetchNextPage,
    ]);

    useEffect(() => {
      if (!isActive || !localDedupEnabled || recentExposureKeys === null)
        return;

      const frame = requestAnimationFrame(() => {
        flashListRef.current?.recomputeViewableItems();
      });
      return () => cancelAnimationFrame(frame);
    }, [isActive, localDedupEnabled, recentExposureKeys]);

    React.useImperativeHandle(ref, () => ({
      scrollToTop: () => scrollListToTop(flashListRef.current),
      refresh: handleRefresh,
    }));

    return (
      <>
        <ActiveScreenTracker activeRef={activeRef} />
        <PullToRefresh
          // 空列表正中已经有一个圈时不能再拉出一个；拉出来的那次由下拉的圈显示。
          enabled={
            isActive &&
            (isRefreshing || flattenedData.length > 0 || !ringWhenEmpty)
          }
          indicatorTop={contentTop}
          gapAbove={FLOATING_HEADER_GAP}
          onRefresh={handleRefresh}
          refreshing={isRefreshing}
          backgroundColor={backgroundColor}
          indicatorColor={tintColor}
          indicatorTrackColor={indicatorTrackColor}
        >
          <AnimatedFlashList
            ref={flashListRef}
            showsVerticalScrollIndicator={false}
            bounces
            alwaysBounceVertical
            nestedScrollEnabled
            overScrollMode="never"
            data={flattenedData}
            extraData={collapsedRowProps}
            keyExtractor={(item, index) => {
              if (isCollapsedGroup(item)) return `collapsed-${item.groupKey}`;
              const key = getInMemoryFeedKey(item);
              return `feed-${key || index}`;
            }}
            getItemType={(item) =>
              isCollapsedGroup(item)
                ? 'collapsed'
                : tab === 'hot'
                  ? 'hot'
                  : getFeedCardLayoutType(item as FeedItem)
            }
            onEndReached={handleEndReached}
            {...listPreload}
            drawDistance={FEED_DRAW_DISTANCE}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={viewabilityConfig}
            onScroll={scrollHandler}
            scrollEventThrottle={16}
            contentContainerStyle={{
              paddingTop: contentTop,
              paddingBottom: listEnd.paddingBottom,
            }}
            onLayout={listEnd.onLayout}
            onContentSizeChange={listEnd.onContentSizeChange}
            renderItem={({ item }: { item: FeedListItem }) => {
              if (isCollapsedGroup(item)) {
                return (
                  <CollapsedContentRow group={item} {...collapsedRowProps} />
                );
              }
              return tab === 'hot' ? (
                // tab 在该 FeedList 实例生命周期内不变，是可靠的运行时判别：
                // hot tab 的 data 只含 HotItem，其余 tab 只含 FeedItem（折叠行已在上层排除）。
                <HotCard item={item as HotItem} />
              ) : (
                <FeedCard
                  item={item as FeedItem}
                  tab={tab}
                  onUninterested={
                    tab === 'recommend' && isSignedIn && localAccountKey
                      ? markUninterested
                      : undefined
                  }
                />
              );
            }}
            ListHeaderComponent={
              isSignedIn && tab === 'following' ? (
                <RecentMoments
                  isActive={isActive}
                  parentGesture={pagerGesture}
                  onInteractionChange={onRecentMomentsInteractionChange}
                />
              ) : null
            }
            ListFooterComponent={
              !isFetchNextPageError &&
              !isFetchingNextPage &&
              !isPendingIntent &&
              (filterEnabled || localDedupEnabled) &&
              !isError &&
              !isRefreshing &&
              !isRefetching &&
              !isLoading &&
              flattenedData.length <= MIN_RENDERABLE_ITEMS &&
              (!hasNextPage || autoFetchExhausted) ? (
                hasNextPage ? (
                  <BouncyButton
                    onPress={() => {
                      cancelPendingIntent();
                      void fetchNextPage();
                    }}
                    className="items-center p-5"
                  >
                    <Text type="primary">过滤后内容偏少，点击继续加载</Text>
                  </BouncyButton>
                ) : (
                  <Text
                    type="secondary"
                    style={{ textAlign: 'center', margin: 20, fontSize: 12 }}
                  >
                    过滤后内容偏少，已无更多可加载
                  </Text>
                )
              ) : (
                <ListFooter
                  cardGap={8}
                  count={flattenedData.length}
                  loading={isFetchingNextPage || isPendingIntent}
                  hasMore={hasNextPage}
                  failed={isFetchNextPageError}
                  error={feedError}
                  onRetry={() => {
                    cancelPendingIntent();
                    void fetchNextPage();
                  }}
                  hint={needsScroll ? '继续上滑加载' : undefined}
                  inset={false}
                />
              )
            }
            ListEmptyComponent={
              isRefreshing ? null : ringWhenEmpty ? (
                <View className="flex-1 items-center justify-center mt-[100px] bg-transparent">
                  <ThemedLoadingIndicator size={36} color={tintColor} />
                </View>
              ) : isError ? (
                <QueryErrorView
                  message="内容加载失败"
                  error={feedError}
                  onRetry={() => void refetch()}
                />
              ) : (
                <View className="flex-1 items-center justify-center mt-[100px] bg-transparent">
                  <Text type="secondary">暂无内容 喵~</Text>
                </View>
              )
            }
          />
        </PullToRefresh>
      </>
    );
  },
);

// 数据解析函数保持不变 (省略以节省空间，实际代码中应保留)
function parseFollowingData(item: RawFeedItem): FeedItem | null {
  const target = item.target;
  if (!target) return null;
  const type = target.type;
  let appType: 'answers' | 'articles' | 'pins' | 'questions' | null = null;
  if (type === 'answer') appType = 'answers';
  else if (type === 'article') appType = 'articles';
  else if (type === 'pin') appType = 'pins';
  else if (type === 'question') appType = 'questions';

  if (!appType) return null;

  return {
    id: target.id?.toString() || Math.random().toString(),
    title: target.question?.title || target.title || '',
    questionId:
      target.question?.id?.toString() ||
      (type === 'question' ? target.id?.toString() : ''),
    // 时间戳
    actionText: formatFeedActionText(
      item.action_text,
      item.actors?.[0]?.name,
      item.updated_time,
    ),
    // The action line already names the author of their own activity.
    hideAuthor: actionTextNamesAuthor(
      item.action_text,
      item.actors?.[0],
      target.author?.id,
    ),
    actor: getNamedActor(item.action_text, item.actors?.[0]),
    author: {
      id: target.author?.id || '',
      url_token: target.author?.url_token || '',
      name: target.author?.name || '匿名用户',
      avatar:
        target.author?.avatar_url ||
        'https://picx.zhimg.com/v2-abed1a8c04700ba7d72b45195223e0ff_l.jpg',
      headline: target.author?.headline || '',
    },
    excerpt:
      target.excerpt ||
      (Array.isArray(target.content)
        ? target.content[0]?.content
        : target.content) ||
      '',
    content: target.content || '',
    created_time: target.created_time,
    updated_time: target.updated_time,
    ...(appType === 'answers' &&
      Array.isArray(target.endorsements) && {
        endorsements: target.endorsements,
      }),
    image:
      target.thumbnail ||
      (target.content_img && target.content_img.length > 0
        ? target.content_img[0]
        : null),
    voteCount: getContentVoteCount(appType, target) ?? 0,
    commentCount: target.comment_count || 0,
    ...getContentCollectionMetadata(target),
    voted: getContentVoteState(appType, target) ?? 0,
    type: appType,
    ...getTargetFilterMetadata(target),
    isAdPromotion: hasAdPromotion(item.promotion_extra),
    topics: target.topics?.map((topic) => ({
      id: topic.id,
      name: topic.name,
    })),
  };
}

function seedAnswerDetailsFromFeed(
  queryClient: QueryClient,
  items: RawFeedItem[],
) {
  for (const item of items) {
    const target = (item.target || item) as unknown as RawFeedTarget;
    const id = target.id?.toString().trim();

    if (!id || !hasReusableAnswerDetail(target)) continue;

    queryClient.setQueryData(['answer-detail', id], (existing: unknown) =>
      existing == null ? target : existing,
    );
  }
}

function parseHotData(item: RawFeedItem, index: number): HotItem {
  const target = item.target || (item as unknown as RawFeedTarget);
  const questionId =
    target.link?.url?.split('/').pop() || target.url?.split('/').pop() || '';

  // Handle fallback fields for both JSON structures
  const hotValue =
    target.metrics_area?.text || item.detail_text || target.detail_text || '';
  const answerCount =
    item.feed_specific?.answer_count || target.answer_count || 0;

  // Reconstruct labelArea if it's missing but we have card_label
  let labelArea = target.label_area || null;
  if (!labelArea) {
    if (item.card_label?.type === 'new' || item.debut) {
      labelArea = { type: 'text', text: '新', normal_color: '#ff9607' };
    } else if (item.card_label?.type === 'hot') {
      labelArea = { type: 'text', text: '热', normal_color: '#f65324' };
    }
  }

  return {
    id:
      item.id?.toString() || target.id?.toString() || Math.random().toString(),
    questionId: questionId,
    rank: index + 1,
    title: target.title_area?.text || target.title || '无标题',
    excerpt: target.excerpt_area?.text || target.excerpt || '',
    image:
      target.image_area?.url ||
      item.children?.[0]?.thumbnail ||
      item.image_url ||
      null,
    hotValue,
    answerCount,
    labelArea,
  };
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pager: { flex: 1 },

  bottomBarContainer: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 1001,
  },
  bottomBlur: { borderRadius: 32, overflow: 'hidden', height: 64 },
  bottomNavItems: {
    flexDirection: 'row',
    height: BOTTOM_NAV_HEIGHT,
    alignItems: 'center',
    position: 'relative',
  },
  bottomTabIconLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomTabItem: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomIndicator: {
    position: 'absolute',
    height: 44,
    borderRadius: 22,
    left: 10,
  },
});
