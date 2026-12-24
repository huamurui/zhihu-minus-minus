import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated } from 'react-native';
import { type FeedItem, getMemberWithFallback } from '@/api/zhihu';
import { FeedCard } from '@/components/FeedCard';
import { ListFooter } from '@/components/ListFooter';
import { ListRefreshControl } from '@/components/ListRefreshControl';
import { getProfileFeedBody } from '@/components/profile/profileSearchResults';
import { QueryErrorView } from '@/components/QueryErrorView';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useFixedHeaderEntryProgress } from '@/features/adaptive-layout/PaneContext';
import { useListPreload } from '@/hooks/useListPreload';
import { useUserCreations } from '@/hooks/useUserCreations';
import {
  type AnswerReadingContext,
  getProfileAnswerReadingContext,
} from '@/utils/answerReadingContext';
import { toUserCreationFeedItem } from '@/utils/userCreations';
import { getRecentActivityReadBoundary } from '@/utils/userProfile';

type PublishedStreamRow =
  | {
      key: string;
      kind: 'content';
      item: FeedItem;
      answerContext: AnswerReadingContext;
    }
  | {
      key: 'read-boundary';
      kind: 'read-boundary';
    };

interface UserPublishedStreamProps {
  id: string;
  unreadCount: number;
  isActive: boolean;
  enabled: boolean;
}

/** Each user owns their list, refresh state and entry unread boundary. */
export function UserPublishedStream({
  id,
  unreadCount,
  isActive,
  enabled,
}: UserPublishedStreamProps) {
  const listPreload = useListPreload(0.5);
  const entryProgress = useFixedHeaderEntryProgress();
  const contentEntryStyle = useMemo(
    () =>
      entryProgress && {
        transformOrigin: '50% 0%' as const,
        transform: [
          {
            scale: entryProgress.interpolate({
              inputRange: [0, 1],
              outputRange: [1.03, 1],
            }),
          },
        ],
      },
    [entryProgress],
  );
  const primaryColor = useThemeColor({}, 'primary');
  const [entryUnreadCount, setEntryUnreadCount] = useState(unreadCount);
  const refreshPending = useRef(false);

  const {
    data: member,
    isLoading: isMemberLoading,
    isError: isMemberError,
    refetch: refetchMember,
  } = useQuery({
    queryKey: ['user-detail', id],
    queryFn: () => getMemberWithFallback(id),
    enabled,
  });

  const {
    activities,
    isLoading,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isFetching,
    refresh,
    refreshing,
    refetch,
  } = useUserCreations(member, enabled);

  const isEnd = !isLoading && !isError && !hasNextPage;
  const readBoundary = getRecentActivityReadBoundary(
    entryUnreadCount,
    activities.length,
    isEnd,
  );
  const rows: PublishedStreamRow[] = [];
  const handleRefresh = () => {
    if (!isActive || refreshPending.current || refreshing) return;
    refreshPending.current = true;
    // The entry count describes the old snapshot, not newly arrived creations.
    setEntryUnreadCount(0);
    void refresh()
      .catch(() => undefined)
      .finally(() => {
        refreshPending.current = false;
      });
  };

  if (member) {
    activities.forEach((activity, index) => {
      const item = toUserCreationFeedItem(activity, member);
      if (item) {
        rows.push({
          key: `published-${item.type}-${item.id}`,
          kind: 'content',
          item: { ...item, ...getProfileFeedBody(activity.target) },
          answerContext: getProfileAnswerReadingContext(
            activity.target?.author ?? {},
            member,
            id,
          ),
        });
      }
      if (index + 1 === readBoundary) {
        rows.push({ key: 'read-boundary', kind: 'read-boundary' });
      }
    });
  }

  return (
    <Animated.View
      testID="published-stream-entry-content"
      style={[{ flex: 1 }, contentEntryStyle]}
    >
      {isMemberLoading ? (
        <View className="flex-1 items-center justify-center bg-transparent">
          <ActivityIndicator color={primaryColor} />
        </View>
      ) : isMemberError || !member ? (
        <QueryErrorView
          message="用户资料加载失败"
          onRetry={() => void refetchMember()}
        />
      ) : (
        <FlashList<PublishedStreamRow>
          data={rows}
          keyExtractor={(row) => row.key}
          renderItem={({ item: row }) =>
            row.kind === 'content' ? (
              <FeedCard item={row.item} answerContext={row.answerContext} />
            ) : (
              <View className="flex-row items-center mx-4 my-5 bg-transparent">
                <View className="flex-1 h-px bg-black/10 dark:bg-white/10" />
                <Text type="secondary" className="mx-3 text-xs">
                  已看完本次更新
                </Text>
                <View className="flex-1 h-px bg-black/10 dark:bg-white/10" />
              </View>
            )
          }
          contentContainerStyle={{ paddingTop: 10 }}
          refreshControl={
            <ListRefreshControl
              loading={isLoading}
              refreshing={refreshing}
              onRefresh={handleRefresh}
              // 列表顶上自己留了 10，圈往下移一半才在正中。
              indicatorTop={5}
            />
          }
          onEndReached={() => {
            if (
              isActive &&
              hasNextPage &&
              !isFetching &&
              !isFetchNextPageError &&
              !refreshing &&
              !refreshPending.current
            )
              void fetchNextPage();
          }}
          {...listPreload}
          ListEmptyComponent={
            isLoading ? (
              <ActivityIndicator
                style={{ marginTop: 100 }}
                color={primaryColor}
              />
            ) : isError ? (
              <QueryErrorView
                message="发布内容加载失败"
                onRetry={() => void refetch()}
              />
            ) : (
              <Text type="secondary" className="text-center mt-20 text-sm">
                暂无发布内容
              </Text>
            )
          }
          ListFooterComponent={
            <ListFooter
              cardGap={8}
              count={rows.length}
              endTextFrom={4}
              loading={isFetchingNextPage}
              hasMore={hasNextPage}
              failed={isFetchNextPageError}
              failedText="更多创作加载失败"
              onRetry={() => void fetchNextPage()}
            />
          }
        />
      )}
    </Animated.View>
  );
}
