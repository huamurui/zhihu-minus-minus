import { FlashList } from '@shopify/flash-list';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { hasAuthenticationCookie } from '@/api/client';
import { getCollection, getCollectionDetail } from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import { CollapsedContentRow } from '@/components/CollapsedContentRow';
import { CreationCard } from '@/components/CreationCard';
import { ListFooter } from '@/components/ListFooter';
import { ListRefreshControl } from '@/components/ListRefreshControl';
import { QueryErrorView } from '@/components/QueryErrorView';
import { Text, View } from '@/components/Themed';
import { ThemedLoadingIndicator } from '@/components/ThemedLoadingIndicator';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useContentListFilter } from '@/hooks/useContentListFilter';
import { useRefreshAction } from '@/hooks/useRefreshAction';
import { useZhihuInfiniteQuery } from '@/hooks/useZhihuInfiniteQuery';
import { useAuthStore } from '@/store/useAuthStore';
import type { ZhihuCollectionItem } from '@/types/zhihu';
import { getCollectionPreview } from '@/utils/collectionPreview';
import { getTargetFilterSignals } from '@/utils/contentFilterSignals';
import { isCollapsedGroup } from '@/utils/feedFilter';
import { htmlToPlainText } from '@/utils/plainText';
import { refreshInfiniteQuery } from '@/utils/query';

type CollectionTarget = Parameters<typeof getTargetFilterSignals>[0];

const getItemKey = (item: ZhihuCollectionItem) =>
  `${item.content.type}:${item.content.id}`;

export default function CollectionDetailScreen() {
  const colorScheme = useColorScheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const navigation = useNavigation();
  const borderColor = Colors[colorScheme].border;

  useEffect(() => {
    navigation.setOptions({ title: '收藏夹' });
  }, [navigation]);

  const {
    isPlaceholderData,
    data: collection,
    isError: collectionError,
    refetch: refetchCollection,
  } = useQuery({
    queryKey: ['collection-detail', id],
    queryFn: () => getCollection(id),
    placeholderData: () => getCollectionPreview(queryClient, id),
  });

  const {
    data: listData,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isFetching,
    refetch,
    isError: contentsError,
  } = useZhihuInfiniteQuery({
    queryKey: ['collection-contents', id],
    queryFn: ({ pageParam = 0 }) =>
      getCollectionDetail(id, 20, pageParam as number),
    initialPageParam: 0,
  });

  const { refresh, refreshing } = useRefreshAction(() =>
    Promise.all([
      refetchCollection(),
      refreshInfiniteQuery(queryClient, ['collection-contents', id]),
    ]),
  );

  const myId = useAuthStore((state) => state.me?.id);
  const creatorId = collection?.collection?.creator?.id;
  const description = htmlToPlainText(collection?.collection?.description);
  // 收藏夹内容接口不返回当前用户的收藏状态；自己的收藏夹里每一项都已收藏。
  const isOwnCollection =
    Boolean(myId) && creatorId != null && String(creatorId) === String(myId);

  // 列表每换一个新数组就会重新检查是否到底；内容没变时要保持同一个，否则下一页失败会反复请求。
  const contents = useMemo(
    () =>
      listData?.pages
        .flatMap((page) => page.data)
        .filter((item) => item.content) ?? [],
    [listData],
  );
  const { filterEnabled, filterItems, collapsedRowProps } =
    useContentListFilter('collection', String(id));
  const signedIn = useAuthStore((state) =>
    hasAuthenticationCookie(state.cookies),
  );
  // 只有确定是别人的收藏夹才过滤：自己的只加标签，分不清时也不隐藏。
  const isOthersCollection =
    creatorId != null && !isOwnCollection && (!signedIn || Boolean(myId));
  // 等知道是谁的再显示，否则内容会先出现再消失。
  // 从列表带过来的收藏夹可能没有创建者，那也要等。
  const waitingForOwner =
    filterEnabled &&
    !collectionError &&
    (!collection || (isPlaceholderData && creatorId == null));
  const rows = useMemo(() => {
    if (waitingForOwner) return [];
    if (!isOthersCollection) return contents;
    return filterItems(
      contents,
      (item) => getTargetFilterSignals(item.content as CollectionTarget),
      getItemKey,
    );
  }, [contents, filterItems, isOthersCollection, waitingForOwner]);

  return (
    <View className="flex-1">
      <View
        className="p-5"
        style={{
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: borderColor,
        }}
      >
        {collectionError ? (
          <QueryErrorView
            compact
            message="收藏夹信息加载失败"
            onRetry={() => void refetchCollection()}
          />
        ) : (
          <>
            {collection ? (
              <Text className="text-xl font-bold">
                {collection.collection?.title || '未命名收藏夹'}
              </Text>
            ) : (
              // 从链接直接进来时还不知道名称：占住同样的高度，不先显示假标题。
              <View
                accessible
                accessibilityLabel="正在加载收藏夹"
                className="bg-transparent"
              >
                <Text className="text-xl font-bold"> </Text>
                <View
                  className="absolute left-0 top-1 bottom-1 w-32 rounded-md"
                  style={{ backgroundColor: borderColor }}
                />
              </View>
            )}
            {description ? (
              <Text type="secondary" className="text-sm mt-2.5 leading-5">
                {description}
              </Text>
            ) : null}
          </>
        )}
      </View>

      <FlashList
        data={rows}
        keyExtractor={(item) =>
          isCollapsedGroup(item)
            ? `collapsed:${item.groupKey}`
            : getItemKey(item)
        }
        renderItem={({ item }) => {
          if (isCollapsedGroup(item))
            return <CollapsedContentRow group={item} {...collapsedRowProps} />;
          const content = item.content;
          if (!content) return null;
          const type = content.type === 'zvideo' ? 'video' : content.type;
          if (
            type !== 'answer' &&
            type !== 'article' &&
            type !== 'pin' &&
            type !== 'question' &&
            type !== 'video'
          )
            return null;
          return (
            <CreationCard
              item={content}
              type={type}
              // 别人的收藏夹不知道自己收没收藏，不能当成没收藏。
              defaultCollected={isOwnCollection || undefined}
            />
          );
        }}
        {...({ estimatedItemSize: 150 } as object)}
        onEndReached={() => {
          if (hasNextPage && !isFetching && !isFetchNextPageError)
            void fetchNextPage();
        }}
        refreshControl={
          <ListRefreshControl
            loading={isLoading || waitingForOwner}
            refreshing={refreshing}
            onRefresh={() => void refresh()}
          />
        }
        ListEmptyComponent={() => (
          <View className="px-6 py-16 items-center">
            {isLoading || waitingForOwner ? (
              <ThemedLoadingIndicator initial />
            ) : contentsError ? (
              <QueryErrorView
                compact
                message="收藏内容加载失败"
                onRetry={() => void refetch()}
              />
            ) : contents.length > 0 ? (
              // 列表没有行时不会自己翻页，要给一个入口。
              <>
                <Text type="secondary">
                  {`已加载的 ${contents.length} 条都按过滤规则隐藏了`}
                </Text>
                {hasNextPage ? (
                  <BouncyButton
                    accessibilityRole="button"
                    disabled={isFetchingNextPage}
                    onPress={() => void fetchNextPage()}
                    className="mt-3 px-5 py-2"
                  >
                    <Text type="primary">
                      {isFetchingNextPage ? '加载中…' : '继续加载'}
                    </Text>
                  </BouncyButton>
                ) : null}
              </>
            ) : (
              <Text type="secondary">这个收藏夹空空如也喵</Text>
            )}
          </View>
        )}
        ListFooterComponent={
          <ListFooter
            cardGap={10}
            count={contents.length}
            loading={isFetchingNextPage}
            hasMore={hasNextPage}
            failed={isFetchNextPageError}
            onRetry={() => void fetchNextPage()}
          />
        }
      />
    </View>
  );
}
