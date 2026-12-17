import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { hasAuthenticationCookie } from '@/api/client';
import {
  type FeedItem,
  getAnswer,
  getArticle,
  getPin,
  getQuestion,
} from '@/api/zhihu';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import {
  getRichContentQueryKey,
  hasInlineRichContent,
  RICH_CONTENT_STALE_TIME,
  ZhihuContent,
} from '@/features/rich-content';
import { useAuthStore } from '@/store/useAuthStore';
import type { ZhihuContentSegment } from '@/types/zhihu';
import { getFeedExcerptText } from '@/utils/plainText';
import { FeedExcerpt } from './FeedExcerpt';
import { StableAvatar } from './StableAvatar';
import { Text, useThemeColor, View } from './Themed';

interface FeedCardPreviewProps {
  item: FeedItem;
}

interface PreviewDetail {
  content?: string | ZhihuContentSegment[];
  link_card_info?: Record<string, string>;
}

const PREVIEW_WIDTH = 320;
const PREVIEW_PADDING = 16;

function getResponseStatus(error: unknown) {
  if (!error || typeof error !== 'object' || !('response' in error)) {
    return undefined;
  }
  const response = error.response;
  if (!response || typeof response !== 'object' || !('status' in response)) {
    return undefined;
  }
  return typeof response.status === 'number' ? response.status : undefined;
}

export function FeedCardPreview({ item }: FeedCardPreviewProps) {
  const colorScheme = useColorScheme();
  const primaryColor = useThemeColor({}, 'primary');
  const cookies = useAuthStore((state) => state.cookies);
  const isVideo = item.type === 'videos';
  const typeKey =
    item.type === 'answers'
      ? 'answer'
      : item.type === 'articles'
        ? 'article'
        : item.type === 'pins'
          ? 'pin'
          : 'question';
  const inlineContent = item.content;
  const hasInlineContent =
    hasInlineRichContent(inlineContent) &&
    !(
      item.type === 'answers' &&
      (item.answerType?.toUpperCase() === 'PAID' ||
        item.contentNeedTruncated === true)
    );
  const queryKey = isVideo
    ? ['video-preview', item.id]
    : getRichContentQueryKey(
        item.type as Exclude<typeof item.type, 'videos'>,
        item.id,
        hasAuthenticationCookie(cookies),
      );

  const { data: fullData, isLoading } = useQuery<PreviewDetail | null>({
    queryKey,
    queryFn: async () => {
      try {
        if (item.type === 'answers') {
          return await getAnswer(item.id);
        }
        if (item.type === 'articles') {
          return await getArticle(item.id);
        }
        if (item.type === 'pins') {
          return await getPin(item.id);
        }
        if (item.type === 'questions') {
          return await getQuestion(item.id);
        }
        return null;
      } catch (error: unknown) {
        if (getResponseStatus(error) === 404) {
          return null;
        }
        throw error;
      }
    },
    enabled: !isVideo && !hasInlineContent,
    placeholderData: hasInlineContent ? { content: inlineContent } : undefined,
    staleTime: RICH_CONTENT_STALE_TIME,
    retry: false,
  });
  const renderPlaceholder = useCallback(
    () => (
      <View className="bg-transparent mb-2">
        <FeedExcerpt
          html={item.excerpt}
          isPlainText={item.excerptIsPlainText}
          numberOfLines={0}
        />
        <View className="flex-row items-center mt-3 bg-transparent">
          <ActivityIndicator size="small" color={primaryColor} />
          <Text className="ml-2 text-xs opacity-60">正在准备完整内容...</Text>
        </View>
      </View>
    ),
    [item.excerpt, item.excerptIsPlainText, primaryColor],
  );
  const hasFullContent = hasInlineRichContent(fullData?.content);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: Colors[colorScheme].backgroundSecondary,
        },
      ]}
    >
      {/* Author Profile */}
      <View className="flex-row items-center mb-3 bg-transparent">
        <StableAvatar
          uri={item.author.avatar}
          className="w-7 h-7 rounded-full"
        />
        <View className="ml-2 bg-transparent flex-1">
          <Text className="text-sm font-bold text-foreground dark:text-foreground-dark">
            {item.author.name}
          </Text>
          {item.author.headline ? (
            <Text
              numberOfLines={1}
              className="text-[11px] text-tertiary dark:text-tertiary-dark mt-0.5"
            >
              {item.author.headline}
            </Text>
          ) : null}
        </View>
      </View>

      {/* Content Title */}
      {item.title ? (
        <Text
          numberOfLines={2}
          className="text-base font-bold mb-2.5 text-foreground dark:text-foreground-dark leading-6"
        >
          {item.title}
        </Text>
      ) : null}

      {/* Scrollable Content Body */}
      <ScrollView
        style={styles.scrollContainer}
        showsVerticalScrollIndicator={true}
      >
        {isVideo ? (
          <Text type="secondary" className="leading-6">
            {getFeedExcerptText(item) || '点击卡片打开视频'}
          </Text>
        ) : isLoading ? (
          renderPlaceholder()
        ) : !hasFullContent ? (
          <FeedExcerpt
            html={item.excerpt}
            isPlainText={item.excerptIsPlainText}
            numberOfLines={0}
          />
        ) : (
          <View className="bg-transparent mb-2">
            <ZhihuContent
              content={
                typeof fullData?.content === 'string'
                  ? fullData.content
                  : undefined
              }
              contentArray={
                item.type === 'pins' && Array.isArray(fullData?.content)
                  ? fullData.content
                  : undefined
              }
              linkCardInfo={fullData?.link_card_info}
              objectId={item.id}
              type={typeKey}
              useNative={true}
              initialContentWidth={PREVIEW_WIDTH - PREVIEW_PADDING * 2}
              renderPlaceholder={renderPlaceholder}
            />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: PREVIEW_WIDTH,
    maxHeight: 450,
    padding: PREVIEW_PADDING,
    borderRadius: 16,
  },
  scrollContainer: {
    maxHeight: 330,
  },
});
