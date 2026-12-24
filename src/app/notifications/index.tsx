import { FlashList } from '@shopify/flash-list';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { type Href, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  View as NativeView,
  StyleSheet,
} from 'react-native';
import PagerView, {
  type PagerViewOnPageScrollEvent,
  type PagerViewRef,
} from 'react-native-pager-view';
import Animated, {
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useEvent,
  useSharedValue,
} from 'react-native-reanimated';
import { getNotifications, markAllNotificationsRead } from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import { ListFooter } from '@/components/ListFooter';
import { ListRefreshControl } from '@/components/ListRefreshControl';
import { NotificationItem } from '@/components/notifications/NotificationItem';
import { QueryErrorView } from '@/components/QueryErrorView';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useStickerCatalogue } from '@/hooks/useCommentQueries';
import { useRefreshAction } from '@/hooks/useRefreshAction';
import { useTabStripFollow } from '@/hooks/useTabStripFollow';
import type { ZhihuNotificationItem } from '@/types/zhihu';
import {
  getNotificationPath,
  groupNotifications,
  hasStickerLabel,
  type NotificationRow,
} from '@/utils/notification';
import { refreshInfiniteQuery } from '@/utils/query';

const NOTIFICATION_TYPES = [
  { label: '全部', value: 'all' },
  { label: '赞同', value: 'like' },
  { label: '评论', value: 'comment' },
  { label: '关注', value: 'follow' },
  { label: '邀请', value: 'invite' },
];

const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

export default function NotificationScreen() {
  const colorScheme = useColorScheme();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const borderColor = Colors[colorScheme].border;
  const [selectedIndex, setSelectedIndex] = useState(0);
  // 滑到过的标签才加载，之后一直留着，切回去时位置不变。
  const [visited, setVisited] = useState<ReadonlySet<number>>(new Set([0]));
  const pagerRef = useRef<PagerViewRef>(null);
  // 标签的底色和文字都跟着页面滑动的位置走。
  const pagerProgress = useSharedValue(0);
  const pageScrollHandler = useEvent<PagerViewOnPageScrollEvent>(
    (event) => {
      'worklet';
      if (event.eventName.endsWith('onPageScroll')) {
        pagerProgress.value = event.position + event.offset;
      }
    },
    ['onPageScroll'],
  );
  const tabStrip = useTabStripFollow(pagerProgress, NOTIFICATION_TYPES.length);
  const selectPage = (index: number) => {
    setSelectedIndex(index);
    setVisited((previous) =>
      previous.has(index) ? previous : new Set([...previous, index]),
    );
  };

  useEffect(() => {
    navigation.setOptions({ title: '消息通知' });
  }, [navigation]);

  const markReadMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
      // What is cached still says unread; ask again on the next visit.
      queryClient.invalidateQueries({
        queryKey: ['notifications'],
        refetchType: 'none',
      });
    },
  });

  // Later pages and other tabs say what is new only while it is still unread,
  // so everything is marked on the way out, and only if a list was shown.
  const listShown = useRef(false);
  const handleListShown = useCallback(() => {
    listShown.current = true;
  }, []);
  useFocusEffect(
    useCallback(
      () => () => {
        if (!listShown.current) return;
        listShown.current = false;
        markReadMutation.mutate();
      },
      [markReadMutation.mutate],
    ),
  );

  return (
    <View className="flex-1">
      <View
        className="h-[50px]"
        style={{
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: borderColor,
        }}
      >
        <Animated.ScrollView
          ref={tabStrip.scrollRef}
          horizontal
          accessibilityRole="tablist"
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={tabStrip.onScroll}
          onLayout={(event) =>
            tabStrip.setViewportWidth(event.nativeEvent.layout.width)
          }
          onContentSizeChange={tabStrip.setContentWidth}
          contentContainerStyle={{
            paddingHorizontal: 10,
            alignItems: 'center',
          }}
        >
          {NOTIFICATION_TYPES.map((type, index) => (
            <NotificationTab
              key={type.value}
              index={index}
              label={type.label}
              selected={selectedIndex === index}
              progress={pagerProgress}
              onMeasure={tabStrip.setTabLayout}
              onPress={() => {
                pagerRef.current?.setPage(index);
                selectPage(index);
              }}
            />
          ))}
        </Animated.ScrollView>
      </View>

      <AnimatedPagerView
        ref={pagerRef}
        style={{ flex: 1 }}
        initialPage={0}
        onPageScroll={pageScrollHandler}
        onPageSelected={(event) => selectPage(event.nativeEvent.position)}
      >
        {NOTIFICATION_TYPES.map((type, index) => (
          <NativeView key={type.value} collapsable={false} className="flex-1">
            {visited.has(index) ? (
              <NotificationList type={type.value} onShown={handleListShown} />
            ) : null}
          </NativeView>
        ))}
      </AnimatedPagerView>
    </View>
  );
}

function NotificationTab({
  index,
  label,
  selected,
  progress,
  onMeasure,
  onPress,
}: {
  index: number;
  label: string;
  selected: boolean;
  progress: SharedValue<number>;
  onMeasure: (index: number, x: number, width: number) => void;
  onPress: () => void;
}) {
  const primaryColor = useThemeColor({}, 'link');
  const pillColor = useThemeColor({}, 'primaryTransparent');
  const textColor = useThemeColor({}, 'text');
  const pillStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, Math.abs(progress.value - index)),
  }));
  const labelStyle = useAnimatedStyle(() => ({
    color: interpolateColor(
      Math.min(1, Math.abs(progress.value - index)),
      [0, 1],
      [primaryColor, textColor],
    ),
  }));
  return (
    <BouncyButton
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      onLayout={(event) =>
        onMeasure(
          index,
          event.nativeEvent.layout.x,
          event.nativeEvent.layout.width,
        )
      }
      className="px-4 py-1.5 mx-1 rounded-full overflow-hidden"
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: pillColor },
          pillStyle,
        ]}
      />
      <Animated.Text
        className="text-sm"
        style={[{ fontWeight: '600' }, labelStyle]}
      >
        {label}
      </Animated.Text>
    </BouncyButton>
  );
}

function NotificationList({
  type,
  onShown,
}: {
  type: string;
  onShown: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const primaryColor = useThemeColor({}, 'link');
  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetching,
    isFetchNextPageError,
    refetch,
    isError,
  } = useInfiniteQuery({
    queryKey: ['notifications', type],
    queryFn: ({ pageParam = '', signal }) =>
      getNotifications(pageParam as string, type, { signal }),
    initialPageParam: '',
    getNextPageParam: (lastPage) => {
      if (!lastPage || lastPage.paging?.is_end) return undefined;
      return lastPage.paging?.next;
    },
  });

  useEffect(() => {
    if (data) onShown();
  }, [data, onShown]);

  const { refresh: handleRefresh, refreshing } = useRefreshAction(() => {
    return refreshInfiniteQuery(queryClient, ['notifications', type], refetch);
  });

  const rows = useMemo(
    () => groupNotifications(data?.pages.flatMap((page) => page.data) ?? []),
    [data],
  );
  const stickers = useStickerCatalogue(
    rows.some((row) => row.type === 'item' && hasStickerLabel(row.item)),
  );

  const openNotification = useCallback(
    (item: ZhihuNotificationItem) => {
      const path = getNotificationPath(item);
      if (path) router.push(path as Href);
    },
    [router.push],
  );

  const renderItem = ({ item: row }: { item: NotificationRow }) =>
    row.type === 'header' ? (
      <Text type="secondary" className="mx-5 mt-4 mb-2 text-[13px]">
        {row.title}
      </Text>
    ) : (
      <NotificationItem
        item={row.item}
        first={row.first}
        last={row.last}
        stickers={stickers}
        onPress={openNotification}
      />
    );

  return (
    <FlashList
      data={rows}
      keyExtractor={(row) =>
        row.type === 'header' ? row.title : String(row.item.id)
      }
      getItemType={(row) => row.type}
      renderItem={renderItem}
      onEndReached={() => {
        if (hasNextPage && !isFetching && !refreshing && !isFetchNextPageError)
          void fetchNextPage();
      }}
      refreshControl={
        <ListRefreshControl
          loading={isLoading}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          // 列表顶上自己留了 8，圈往下移一半才在正中。
          indicatorTop={4}
        />
      }
      contentContainerStyle={{ paddingTop: 8 }}
      ListEmptyComponent={() => (
        <View className="flex-1 px-6 py-20 items-center">
          {isLoading ? (
            <ActivityIndicator color={primaryColor} />
          ) : isError ? (
            <QueryErrorView
              compact
              message="通知加载失败"
              onRetry={() => void refetch()}
            />
          ) : (
            <Text type="secondary">暂无通知喵</Text>
          )}
        </View>
      )}
      ListFooterComponent={
        <ListFooter
          count={rows.length}
          loading={isFetchingNextPage}
          hasMore={hasNextPage}
          failed={isFetchNextPageError}
          failedText="更多通知加载失败"
          onRetry={() => void fetchNextPage()}
        />
      }
    />
  );
}
