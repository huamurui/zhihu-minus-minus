import { FlashList } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigation } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { hasAuthenticationCookie } from '@/api/client';
import { getMyLikes } from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import { CreationCard } from '@/components/CreationCard';
import { ListFooter } from '@/components/ListFooter';
import { ListRefreshControl } from '@/components/ListRefreshControl';
import { QueryErrorView } from '@/components/QueryErrorView';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useZhihuInfiniteQuery } from '@/hooks/useZhihuInfiniteQuery';
import { useAuthStore } from '@/store/useAuthStore';
import type { ZhihuMemberRelation } from '@/types/zhihu';
import { refreshInfiniteQuery } from '@/utils/query';

export default function MyLikesScreen() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const cookies = useAuthStore((state) => state.cookies);
  const isAuthenticated = hasAuthenticationCookie(cookies);
  const colorScheme = useColorScheme();
  const navigation = useNavigation();
  const [activeTab, setActiveTab] = useState<'answers' | 'articles'>('answers');
  const primaryColor = useThemeColor({}, 'link');
  const borderColor = Colors[colorScheme].border;

  useEffect(() => {
    navigation.setOptions({ title: '我的点赞' });
  }, [navigation]);

  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isFetching,
    isError,
    refetch,
    isRefetching,
  } = useZhihuInfiniteQuery({
    queryKey: ['my-likes', activeTab],
    queryFn: ({ pageParam = 0 }) =>
      getMyLikes(activeTab, 20, pageParam as number),
    initialPageParam: 0,
    enabled: isAuthenticated,
  });

  const handleRefresh = useCallback(() => {
    return refreshInfiniteQuery(queryClient, ['my-likes', activeTab], refetch);
  }, [queryClient, activeTab, refetch]);

  const listItems = data?.pages.flatMap((page) => page.data) || [];

  return (
    <View className="flex-1">
      <View
        className="flex-row"
        style={{
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: borderColor,
        }}
      >
        <BouncyButton
          className="flex-1 py-[15px] items-center"
          style={
            activeTab === 'answers'
              ? { borderBottomWidth: 2, borderBottomColor: primaryColor }
              : undefined
          }
          onPress={() => setActiveTab('answers')}
        >
          <Text
            className="font-bold"
            style={{
              color:
                activeTab === 'answers'
                  ? primaryColor
                  : Colors[colorScheme].iconMuted,
            }}
          >
            回答
          </Text>
        </BouncyButton>
        <BouncyButton
          className="flex-1 py-[15px] items-center"
          style={
            activeTab === 'articles'
              ? { borderBottomWidth: 2, borderBottomColor: primaryColor }
              : undefined
          }
          onPress={() => setActiveTab('articles')}
        >
          <Text
            className="font-bold"
            style={{
              color:
                activeTab === 'articles'
                  ? primaryColor
                  : Colors[colorScheme].iconMuted,
            }}
          >
            文章
          </Text>
        </BouncyButton>
      </View>

      <FlashList<ZhihuMemberRelation>
        data={listItems}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <CreationCard
            item={item}
            type={activeTab === 'answers' ? 'answer' : 'article'}
          />
        )}
        onEndReached={() => {
          if (hasNextPage && !isFetching && !isFetchNextPageError)
            fetchNextPage();
        }}
        refreshControl={
          <ListRefreshControl
            loading={isLoading}
            refreshing={isRefetching}
            onRefresh={isAuthenticated ? handleRefresh : undefined}
          />
        }
        ListEmptyComponent={() => (
          <View className="px-6 py-16 items-center">
            {!isAuthenticated ? (
              <BouncyButton onPress={() => router.push('/login')}>
                <Text type="secondary">登录后查看点赞内容，点此登录</Text>
              </BouncyButton>
            ) : isLoading ? (
              <ActivityIndicator color={primaryColor} />
            ) : isError ? (
              <QueryErrorView
                compact
                message="点赞内容加载失败"
                onRetry={() => void handleRefresh()}
              />
            ) : (
              <Text type="secondary">还没有点赞过内容喵</Text>
            )}
          </View>
        )}
        ListFooterComponent={
          <ListFooter
            cardGap={10}
            count={listItems.length}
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
