import { FlashList } from '@shopify/flash-list';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { type Href, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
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

export default function NotificationScreen() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const primaryColor = useThemeColor({}, 'link');
  const borderColor = Colors[colorScheme].border;
  const [selectedType, setSelectedType] = useState('all');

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
    queryKey: ['notifications', selectedType],
    queryFn: ({ pageParam = '', signal }) =>
      getNotifications(pageParam as string, selectedType, { signal }),
    initialPageParam: '',
    getNextPageParam: (lastPage) => {
      if (!lastPage || lastPage.paging?.is_end) return undefined;
      return lastPage.paging?.next;
    },
  });

  // Later pages and other tabs say what is new only while it is still unread,
  // so everything is marked on the way out, and only if a list was shown.
  const listShown = useRef(false);
  useEffect(() => {
    if (data) listShown.current = true;
  }, [data]);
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

  const { refresh: handleRefresh, refreshing } = useRefreshAction(() => {
    return refreshInfiniteQuery(
      queryClient,
      ['notifications', selectedType],
      refetch,
    );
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
    <View className="flex-1">
      <View
        className="h-[50px]"
        style={{
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: borderColor,
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 10,
            alignItems: 'center',
          }}
        >
          {NOTIFICATION_TYPES.map((type) => (
            <BouncyButton
              key={type.value}
              onPress={() => setSelectedType(type.value)}
              className="px-4 py-1.5 mx-1 rounded-full"
              style={
                selectedType === type.value
                  ? { backgroundColor: Colors[colorScheme].primaryTransparent }
                  : undefined
              }
            >
              <Text
                className="text-sm"
                style={
                  selectedType === type.value
                    ? { color: primaryColor, fontWeight: 'bold' }
                    : undefined
                }
              >
                {type.label}
              </Text>
            </BouncyButton>
          ))}
        </ScrollView>
      </View>

      <FlashList
        data={rows}
        keyExtractor={(row) =>
          row.type === 'header' ? row.title : String(row.item.id)
        }
        getItemType={(row) => row.type}
        renderItem={renderItem}
        onEndReached={() => {
          if (
            hasNextPage &&
            !isFetching &&
            !refreshing &&
            !isFetchNextPageError
          )
            void fetchNextPage();
        }}
        refreshControl={
          <ListRefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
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
    </View>
  );
}
