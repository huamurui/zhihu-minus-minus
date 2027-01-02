import { FlashList, type FlashListRef } from '@shopify/flash-list';
import {
  forwardRef,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { type ViewInstance as NativeView, StyleSheet } from 'react-native';
import Reanimated, {
  runOnJS,
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { BouncyButton } from '@/components/BouncyButton';
import { ListFooter } from '@/components/ListFooter';
import { ListRefreshControl } from '@/components/ListRefreshControl';
import { QueryErrorView } from '@/components/QueryErrorView';
import { Text, useThemeColor, View } from '@/components/Themed';
import { ThemedLoadingIndicator } from '@/components/ThemedLoadingIndicator';
import { usePaneEntering } from '@/features/adaptive-layout/PaneContext';
import { useEndReachedPagination } from '@/hooks/useEndReachedPagination';
import {
  useListPreload,
  useListPreloadEnabled,
  useLoadMoreNearEnd,
} from '@/hooks/useListPreload';
import { useRefreshAction } from '@/hooks/useRefreshAction';
import {
  getProfileEmptyHeight,
  getProfileEmptyShift,
  getProfileHeaderSettleOffset,
  getProfileMinContentHeight,
  getProfileResizedOffset,
  type ProfileScrollDirection,
  trackProfileScrollDirection,
} from '@/utils/profileScroll';

const AnimatedFlashList = Reanimated.createAnimatedComponent(FlashList);
const OFFSET_TOLERANCE = 1;
/** Below this release speed no momentum phase follows the drag. */
const REST_VELOCITY = 0.05;
/** 页面停稳后先让当前标签的内容排完，再一个一个搭其他标签。 */
const BACKGROUND_TAB_DELAY_MS = 400;
const BACKGROUND_TAB_STEP_MS = 60;

export interface ProfileListQuery {
  data: unknown[];
  pageCount?: number;
  cursor?: string | number | null;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  hasNextPage: boolean | undefined;
  refetch: () => Promise<unknown>;
  fetchNextPage: () => Promise<unknown>;
  refresh: () => Promise<unknown>;
}

export interface ProfileTabListHandle {
  scrollToOffset: (offset: number, animated?: boolean) => void;
  /** Where this list will stop, counting a header still settling. */
  getRestingOffset: () => number;
}

export interface ProfileTabListProps {
  index: number;
  label: string;
  query: ProfileListQuery;
  headerHeight: number;
  collapseDistance: number;
  viewportHeight: number;
  bottomInset: number;
  offsets: SharedValue<number[]>;
  active: boolean;
  renderItem: (item: unknown) => ReactNode;
  /** 每张卡片下面留的间距；行与行之间用分割线的列表传 0。 */
  cardGap?: number;
  keyExtractor: (item: unknown) => string;
  listHeader?: ReactNode;
  emptyState?: ReactNode;
  /** Keep initial profile placeholders still while the member details load. */
  hideInitialLoadingIndicator?: boolean;
  /** 头部停在半路时自己收放到位；头部没有渐变的页面不需要。 */
  settleHeader?: boolean;
  getItemType?: (item: unknown) => string;
}

interface PendingScroll {
  id: number;
  offset: number;
  animated: boolean;
}

/** 页面滑进来时只搭当前标签的列表，其余的等停稳，不和打开动画挤在一起。 */
function useListReady(index: number, active: boolean): boolean {
  const entering = usePaneEntering();
  const [ready, setReady] = useState(active || !entering);
  useEffect(() => {
    if (ready) return;
    if (active) {
      setReady(true);
      return;
    }
    if (entering) return;
    const timer = setTimeout(
      () => setReady(true),
      BACKGROUND_TAB_DELAY_MS + index * BACKGROUND_TAB_STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [active, entering, index, ready]);
  return ready || active;
}

export const ProfileTabList = forwardRef<
  ProfileTabListHandle,
  ProfileTabListProps
>(function ProfileTabList(
  {
    index,
    label,
    query,
    headerHeight,
    collapseDistance,
    viewportHeight,
    bottomInset,
    offsets,
    active,
    renderItem,
    cardGap = 8,
    keyExtractor,
    listHeader,
    emptyState,
    hideInitialLoadingIndicator = false,
    settleHeader: settles = true,
    getItemType,
  },
  ref,
) {
  const primaryColor = useThemeColor({}, 'primary');
  const indicatorTrackColor = useThemeColor({}, 'border');
  const loadMoreColor = useThemeColor({}, 'controlBackground');
  const listRef = useRef<FlashListRef<unknown> | null>(null);
  const contentRef = useRef<NativeView>(null);
  const loadedRef = useRef(false);
  const listReady = useListReady(index, active);
  const contentHeightRef = useRef(0);
  const measurementIdRef = useRef(0);
  const pendingRef = useRef<PendingScroll | null>(null);
  const requestIdRef = useRef(0);
  const requestedScroll = useSharedValue<{
    id: number;
    offset: number;
  } | null>(null);
  const previousGeometry = useRef({
    headerHeight,
    collapseDistance,
    viewportHeight,
    bottomInset,
  });
  const { refresh, refreshing } = useRefreshAction(query.refresh);
  const refreshPending = useRef(false);
  const paginationPending = useRef(false);

  const emptyHeight = getProfileEmptyHeight(
    viewportHeight,
    headerHeight,
    bottomInset,
  );
  const emptyOverflow =
    emptyHeight - (viewportHeight - headerHeight - bottomInset);
  const emptyShiftStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: getProfileEmptyShift(
          offsets.value[index] ?? 0,
          collapseDistance,
          emptyOverflow,
        ),
      },
    ],
  }));

  const finishScroll = useCallback((requestId: number) => {
    if (pendingRef.current?.id === requestId) pendingRef.current = null;
  }, []);

  const cancelPendingScroll = useCallback(() => {
    pendingRef.current = null;
  }, []);

  const settleHeaderRef = useRef<(offset: number, movedDown: boolean) => void>(
    () => {},
  );
  const settleHeader = useCallback((offset: number, movedDown: boolean) => {
    settleHeaderRef.current(offset, movedDown);
  }, []);
  const dragging = useSharedValue(false);
  const direction = useSharedValue<ProfileScrollDirection>({
    down: true,
    edge: 0,
  });
  // The last offset native reported. FlashList's own getter counts the header
  // padding before the first scroll, and tab sync writes targets to `offsets`.
  const nativeOffset = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      const offset = Math.max(0, event.contentOffset.y);
      nativeOffset.value = offset;
      direction.value = trackProfileScrollDirection(direction.value, offset);
      const currentOffsets = [...offsets.value];
      currentOffsets[index] = offset;
      offsets.value = currentOffsets;
      const request = requestedScroll.value;
      if (request && Math.abs(offset - request.offset) <= OFFSET_TOLERANCE) {
        requestedScroll.value = null;
        runOnJS(finishScroll)(request.id);
      }
    },
    onBeginDrag: () => {
      dragging.value = true;
      requestedScroll.value = null;
      runOnJS(cancelPendingScroll)();
    },
    // 停下时不让顶部昵称半透明、关注者那一行被切掉一半
    onEndDrag: (event) => {
      dragging.value = false;
      if (Math.abs(event.velocity?.y ?? 0) < REST_VELOCITY)
        runOnJS(settleHeader)(event.contentOffset.y, direction.value.down);
    },
    onMomentumEnd: (event) => {
      // Android also sends this when a finger lands on a list still moving.
      if (dragging.value) return;
      runOnJS(settleHeader)(event.contentOffset.y, direction.value.down);
    },
  });

  // FlashList fires onLoad after its first cards are laid out, so a list that is
  // loading or has nothing to show would otherwise hold its scroll forever and
  // leave a header-sized gap above the empty state.
  const isEmpty = query.data.length === 0;

  const applyPendingScroll = useCallback(() => {
    const pending = pendingRef.current;
    if (
      !pending ||
      !(loadedRef.current || isEmpty) ||
      contentHeightRef.current <= 0 ||
      viewportHeight <= 0 ||
      !listRef.current
    ) {
      return;
    }
    const offset = Math.min(
      pending.offset,
      Math.max(0, contentHeightRef.current - viewportHeight),
    );
    requestedScroll.value = { id: pending.id, offset };
    listRef.current.scrollToOffset({ offset, animated: pending.animated });
    // Native need not emit an event for a request to its existing position.
    // Compare with what native last reported, or a dropped scroll would look
    // finished and leave a header-sized gap.
    if (Math.abs(nativeOffset.value - offset) <= OFFSET_TOLERANCE) {
      requestedScroll.value = null;
      finishScroll(pending.id);
    }
  }, [finishScroll, isEmpty, nativeOffset, requestedScroll, viewportHeight]);

  const scrollToOffset = useCallback(
    (offset: number, animated = false) => {
      pendingRef.current = {
        id: ++requestIdRef.current,
        offset: Number.isFinite(offset) ? Math.max(0, offset) : 0,
        animated,
      };
      applyPendingScroll();
    },
    [applyPendingScroll],
  );

  const getSettleOffset = useCallback(
    (offset: number, movedDown: boolean) =>
      // 展开长简介后头部超过一屏，要能停在中间慢慢读
      !settles || headerHeight > viewportHeight
        ? null
        : getProfileHeaderSettleOffset(offset, collapseDistance, movedDown),
    [collapseDistance, headerHeight, settles, viewportHeight],
  );

  settleHeaderRef.current = (offset, movedDown) => {
    // 切标签时的同步滚动自己有目标位置，不再另外收放；手指又按下时不和它抢
    if (pendingRef.current || dragging.value) return;
    const target = getSettleOffset(offset, movedDown);
    if (target !== null) scrollToOffset(target, true);
  };

  useImperativeHandle(
    ref,
    () => ({
      scrollToOffset,
      getRestingOffset: () => {
        if (pendingRef.current) return pendingRef.current.offset;
        const offset = offsets.value[index] ?? 0;
        return getSettleOffset(offset, direction.value.down) ?? offset;
      },
    }),
    [direction, getSettleOffset, index, offsets, scrollToOffset],
  );

  const measureContent = useCallback(() => {
    if (!(loadedRef.current || isEmpty) || !contentRef.current) return;
    const measurementId = ++measurementIdRef.current;
    contentRef.current.measure((_x, _y, width, height) => {
      if (
        measurementId !== measurementIdRef.current ||
        !listRef.current ||
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        width <= 0 ||
        height <= 0
      ) {
        return;
      }
      contentHeightRef.current = height;
      applyPendingScroll();
    });
  }, [applyPendingScroll, isEmpty]);

  useLayoutEffect(() => {
    const previous = previousGeometry.current;
    previousGeometry.current = {
      headerHeight,
      collapseDistance,
      viewportHeight,
      bottomInset,
    };
    if (
      previous.headerHeight === headerHeight &&
      previous.collapseDistance === collapseDistance &&
      previous.viewportHeight === viewportHeight &&
      previous.bottomInset === bottomInset
    ) {
      applyPendingScroll();
      return;
    }
    const offset = pendingRef.current?.offset ?? offsets.value[index] ?? 0;
    measurementIdRef.current += 1;
    contentHeightRef.current = 0;
    requestedScroll.value = null;
    scrollToOffset(
      // Before the first header measurement, pending requests are already
      // absolute offsets. There is no valid old collapse range to remap yet.
      previous.headerHeight <= 0 ||
        (!loadedRef.current && previous.collapseDistance <= 0)
        ? offset
        : getProfileResizedOffset(
            offset,
            previous.collapseDistance,
            collapseDistance,
          ),
    );
    // Padding or sticky-height changes can leave the overall content height
    // unchanged. Explicit measurement also covers that no-onContentSizeChange case.
    measureContent();
    return () => {
      measurementIdRef.current += 1;
    };
  }, [
    applyPendingScroll,
    bottomInset,
    collapseDistance,
    headerHeight,
    index,
    measureContent,
    offsets,
    requestedScroll,
    scrollToOffset,
    viewportHeight,
  ]);

  useLayoutEffect(() => {
    // Offscreen native pages can report zero-sized measurements until selected.
    if (active) measureContent();
  }, [active, measureContent]);

  const isBusy =
    query.isFetching ||
    query.isFetchingNextPage ||
    refreshing ||
    refreshPending.current;

  const fetchNextPageRef = useRef(query.fetchNextPage);
  fetchNextPageRef.current = query.fetchNextPage;

  const onFetchNextPage = useCallback(async () => {
    if (refreshPending.current || paginationPending.current) {
      return { status: 'blocked', reason: 'busy' };
    }
    paginationPending.current = true;
    try {
      return await fetchNextPageRef.current();
    } finally {
      paginationPending.current = false;
    }
  }, []);

  const currentCursor =
    query.cursor !== undefined
      ? query.cursor
      : query.pageCount !== undefined
        ? query.pageCount
        : query.data.length;

  const listPreload = useListPreload(0.4);
  const listPreloadEnabled = useListPreloadEnabled();
  const { handleEndReached, isPendingIntent, cancelPendingIntent } =
    useEndReachedPagination({
      isActive: active,
      hasNextPage: Boolean(query.hasNextPage),
      isFetchNextPageError: query.isFetchNextPageError,
      isBusy,
      cursor: currentCursor,
      onFetchNextPage,
      itemCount: query.data.length,
      listRef,
      endReachedThreshold: listPreload.onEndReachedThreshold,
    });
  useLoadMoreNearEnd({
    enabled: listPreloadEnabled,
    active,
    listRef,
    threshold: listPreload.onEndReachedThreshold,
    loading: isBusy,
    loadMore: handleEndReached,
  });

  const handleRefresh = () => {
    if (!active || refreshPending.current) return;
    cancelPendingIntent();
    refreshPending.current = true;
    void refresh()
      .catch(() => undefined)
      .finally(() => {
        refreshPending.current = false;
      });
  };

  // Mount with the measured spacer from the first frame, so cached cards do
  // not appear underneath the overlay and then jump down after onLayout.
  if (headerHeight <= 0 || !listReady) return null;

  return (
    <AnimatedFlashList
      ref={listRef}
      innerViewRef={
        // RN accepts a nullable ref, but its public prop type omits null.
        contentRef as RefObject<NativeView>
      }
      data={query.data}
      renderItem={({ item }: { item: unknown }) => <>{renderItem(item)}</>}
      keyExtractor={keyExtractor}
      getItemType={getItemType}
      contentContainerStyle={{
        paddingTop: headerHeight,
        minHeight: getProfileMinContentHeight(viewportHeight, collapseDistance),
        paddingBottom: bottomInset,
      }}
      directionalLockEnabled
      maintainVisibleContentPosition={{ disabled: true }}
      scrollEventThrottle={16}
      onScroll={scrollHandler}
      onLoad={() => {
        loadedRef.current = true;
        applyPendingScroll();
        measureContent();
      }}
      onContentSizeChange={(_width, height) => {
        measurementIdRef.current += 1;
        contentHeightRef.current = height;
        applyPendingScroll();
      }}
      onEndReached={handleEndReached}
      {...listPreload}
      refreshControl={
        <ListRefreshControl
          loading={query.isLoading || hideInitialLoadingIndicator}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          indicatorTop={headerHeight}
        />
      }
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        listHeader ? <View className="bg-transparent">{listHeader}</View> : null
      }
      ListEmptyComponent={
        query.isLoading && hideInitialLoadingIndicator ? null : (
          <Reanimated.View
            style={[
              styles.emptyArea,
              { minHeight: emptyHeight },
              emptyShiftStyle,
            ]}
          >
            {query.isLoading ? (
              // Unvisited tabs count as loading; off screen their spinners
              // would keep the whole page redrawing.
              active ? (
                <ThemedLoadingIndicator
                  initial
                  size={28}
                  color={primaryColor}
                  trackColor={indicatorTrackColor}
                />
              ) : null
            ) : query.isError ? (
              <QueryErrorView
                message={`${label}加载失败`}
                error={query.error}
                onRetry={() => void query.refetch().catch(() => undefined)}
              />
            ) : emptyState ? (
              emptyState
            ) : query.hasNextPage &&
              ((query.pageCount ?? 0) > 0 ||
                (query.cursor !== undefined &&
                  query.cursor !== 0 &&
                  query.cursor !== '')) ? (
              <View className="items-center bg-transparent">
                <Text type="secondary" style={styles.emptyNextPageText}>
                  暂无已解析内容，但仍有后续数据
                </Text>
                {query.isFetchingNextPage ? (
                  <ThemedLoadingIndicator
                    size={24}
                    color={primaryColor}
                    trackColor={indicatorTrackColor}
                  />
                ) : (
                  <BouncyButton
                    accessibilityRole="button"
                    accessibilityLabel="继续加载下一页"
                    onPress={() => {
                      void onFetchNextPage().catch(() => undefined);
                    }}
                    style={[
                      styles.loadMoreButton,
                      { backgroundColor: loadMoreColor },
                    ]}
                  >
                    <Text style={styles.loadMoreButtonText}>
                      继续加载下一页
                    </Text>
                  </BouncyButton>
                )}
              </View>
            ) : (
              <Text type="secondary">暂无{label}内容</Text>
            )}
          </Reanimated.View>
        )
      }
      ListFooterComponent={
        query.isError &&
        !query.isFetchNextPageError &&
        query.data.length > 0 ? (
          <QueryErrorView
            compact
            message="刷新失败，已保留原有内容"
            onRetry={handleRefresh}
          />
        ) : (
          <ListFooter
            cardGap={cardGap}
            count={query.data.length}
            endTextFrom={4}
            loading={query.isFetchingNextPage || isPendingIntent}
            hasMore={Boolean(query.hasNextPage)}
            failed={query.isFetchNextPageError}
            onRetry={() => {
              void onFetchNextPage().catch(() => undefined);
            }}
            inset={false}
          />
        )
      }
    />
  );
});

const styles = StyleSheet.create({
  emptyArea: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyNextPageText: {
    marginBottom: 16,
  },
  loadMoreButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  loadMoreButtonText: {
    fontWeight: '600',
    fontSize: 14,
  },
});
