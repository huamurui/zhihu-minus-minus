import Ionicons from '@expo/vector-icons/Ionicons';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { FeedItem } from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import { CommentBubbleIcon } from '@/components/CommentBubbleIcon';
import { ImagePreviewModal } from '@/components/ImagePreviewModal';
import { GlassNavigationButton } from '@/components/navigation/GlassNavigationButton';
import { StackHeaderRow } from '@/components/navigation/StackHeaderRow';
import { StableAvatar } from '@/components/StableAvatar';
import {
  Text,
  useRuntimeThemeColors,
  useThemeColor,
  View,
} from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import { VoteTriangle } from '@/components/VoteTriangle';
import Colors from '@/constants/Colors';
import { PaneReadingToggle } from '@/features/adaptive-layout/PaneReadingToggle';
import { ZhihuContent } from '@/features/rich-content';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { contrastingText } from '@/utils/colorContrast';
import { formatCount } from '@/utils/formatCount';
import { guestPreviewBodyKey } from '@/utils/guestPreview';
import { getCachedImageSource } from '@/utils/imageSource';
import { getFeedExcerptText } from '@/utils/plainText';

function GuestPreviewLayout({
  children,
  typeLabel,
}: {
  children: ReactNode;
  typeLabel?: string;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useRuntimeThemeColors();

  return (
    <View
      style={[styles.container, { backgroundColor: colors.background }]}
      type="default"
    >
      <View
        style={[
          styles.header,
          {
            minHeight: insets.top + 56,
            paddingTop: insets.top,
            paddingLeft: Math.max(insets.left, 15),
            paddingRight: Math.max(insets.right, 15),
            borderBottomColor: colors.border,
          },
        ]}
      >
        <StackHeaderRow
          title={'内容预览'}
          back={
            <GlassNavigationButton
              icon="back"
              accessibilityLabel="返回"
              onPress={() => router.back()}
            />
          }
        >
          <PaneReadingToggle color={colors.textSecondary} />
          <Text className="text-[17px] font-bold">游客预览</Text>
          {typeLabel ? (
            <View
              className="px-2 py-0.5 rounded-full"
              style={{ backgroundColor: colors.primaryTransparent }}
            >
              <Text
                className="text-[11px] font-medium"
                style={{ color: colors.link }}
              >
                {typeLabel}
              </Text>
            </View>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </StackHeaderRow>
      </View>
      {children}
    </View>
  );
}

export default function GuestDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const params = useLocalSearchParams<{
    item?: string;
    bodySession?: string;
  }>();
  const session = useAuthStore(() => getAuthSessionVersion());

  const textColor = Colors[colorScheme].text;
  const secondaryTextColor = Colors[colorScheme].textSecondary;
  const borderColor = Colors[colorScheme].border;
  const cardBg = Colors[colorScheme].backgroundSecondary;
  const tintColor = useThemeColor({}, 'link');
  const onPrimary = useThemeColor({}, 'onPrimary');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // 安全解析传递进来的 Feed 项数据
  const item = useMemo<FeedItem | null>(() => {
    try {
      if (typeof params.item === 'string') {
        return JSON.parse(params.item);
      }
    } catch {
      console.error('[GuestDetail] Failed to parse item data');
    }
    return null;
  }, [params.item]);
  const sameSession = params.bodySession === String(session);
  const { data: cachedBody } = useQuery<NonNullable<FeedItem['content']>>({
    queryKey: guestPreviewBodyKey(
      session,
      sameSession ? item?.type : undefined,
      sameSession ? item?.id : undefined,
    ),
    queryFn: skipToken,
  });
  const content = sameSession ? (cachedBody ?? item?.content) : item?.content;

  if (!item) {
    return (
      <GuestPreviewLayout>
        <View style={styles.centerContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={48}
            color={secondaryTextColor}
          />
          <Text type="secondary" className="mt-3 text-center">
            加载预览失败喵
          </Text>
          <BouncyButton
            className="mt-6 px-6 py-2.5 rounded-full"
            style={{
              backgroundColor: Colors[colorScheme].primaryTransparent,
            }}
            onPress={() => router.back()}
          >
            <Text className="font-bold" style={{ color: tintColor }}>
              返回上一页
            </Text>
          </BouncyButton>
        </View>
      </GuestPreviewLayout>
    );
  }

  // 判断卡片类型：问题、回答、文章或想法
  const isArticle = item.type === 'articles';
  const isPin = item.type === 'pins';
  const isAnswer = item.type === 'answers';
  const isVideo = item.type === 'videos';
  const isQuestion = item.type === 'questions';

  const typeLabel = isVideo
    ? '知乎视频'
    : isArticle
      ? '专栏文章'
      : isPin
        ? '精选想法'
        : isAnswer
          ? '知乎回答'
          : '热门问题';

  const routeType = isArticle
    ? 'article'
    : isPin
      ? 'pin'
      : isVideo
        ? 'video'
        : isQuestion
          ? 'question'
          : 'answer';

  const navigateToComments = () => {
    router.push(
      `/comments/${item.id}?type=${routeType}&count=${item.commentCount || 0}`,
    );
  };

  return (
    <GuestPreviewLayout typeLabel={typeLabel}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingBottom: insets.bottom + 40,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          entering={
            Platform.OS === 'android' ? undefined : FadeIn.duration(400)
          }
          className="bg-transparent"
        >
          {/* 热榜排名的特殊处理 */}
          {item.rank && (
            <View className="flex-row px-5 pt-5 pb-2 bg-transparent items-center">
              <View
                className="w-6 h-6 rounded-md items-center justify-center mr-2"
                style={{
                  backgroundColor:
                    item.rank <= 3
                      ? Colors[colorScheme].hotLabel
                      : Colors[colorScheme].iconMuted,
                }}
              >
                <Text
                  className="text-xs font-bold"
                  style={{
                    color: contrastingText(
                      item.rank <= 3
                        ? Colors[colorScheme].hotLabel
                        : Colors[colorScheme].iconMuted,
                    ),
                  }}
                >
                  {item.rank}
                </Text>
              </View>
              <Text type="secondary" className="text-xs">
                热榜排行 · 热度 {item.hotValue || '未知'}
              </Text>
            </View>
          )}

          {/* 1. 标题 (如果有) */}
          {item.title ? (
            <Text
              className="text-[22px] font-bold leading-8 px-5 pt-5 pb-3"
              style={{ color: textColor }}
            >
              {item.title}
            </Text>
          ) : null}

          {/* 2. 作者卡片 (如果有) */}
          {item.author ? (
            <View className="flex-row items-center px-5 py-3 bg-transparent">
              <StableAvatar
                uri={item.author.avatar}
                className="w-10 h-10 rounded-full"
              />
              <View className="ml-3 flex-1 bg-transparent">
                <Text
                  className="text-[15px] font-bold"
                  style={{ color: textColor }}
                >
                  {item.author.name}
                </Text>
                {item.author.headline ? (
                  <Text
                    type="secondary"
                    className="text-xs mt-0.5"
                    numberOfLines={1}
                    style={{ color: secondaryTextColor }}
                  >
                    {item.author.headline}
                  </Text>
                ) : (
                  <Text
                    type="secondary"
                    className="text-xs mt-0.5"
                    style={{ color: secondaryTextColor }}
                  >
                    知乎优秀内容创作者
                  </Text>
                )}
              </View>
            </View>
          ) : null}

          {/* 2.5 获赞与评论数据展示栏 (在游客详情页展示当前卡片已缓存的数据) */}
          {((item.voteCount !== undefined && item.voteCount > 0) ||
            (item.commentCount !== undefined && item.commentCount > 0)) && (
            <View className="flex-row px-5 py-1 mb-2 bg-transparent gap-3 items-center">
              {item.voteCount !== undefined && item.voteCount > 0 && (
                <View
                  className="flex-row items-center px-3 py-1.5 rounded-full"
                  style={{ backgroundColor: `${tintColor}08` }}
                >
                  <VoteTriangle
                    active={false}
                    direction="up"
                    size={15}
                    color={tintColor}
                  />
                  <Text
                    className="text-xs font-semibold ml-1"
                    style={{ color: tintColor }}
                  >
                    {formatCount(item.voteCount)} 赞同
                  </Text>
                </View>
              )}
              {!isVideo &&
                item.commentCount !== undefined &&
                item.commentCount > 0 && (
                  <BouncyButton
                    onPress={navigateToComments}
                    className="flex-row items-center px-3 py-1.5 rounded-full"
                    style={{ backgroundColor: `${secondaryTextColor}08` }}
                  >
                    <CommentBubbleIcon size={14} color={secondaryTextColor} />
                    <Text
                      className="text-xs font-semibold ml-1"
                      style={{ color: secondaryTextColor }}
                    >
                      {formatCount(item.commentCount)} 评论
                    </Text>
                  </BouncyButton>
                )}
            </View>
          )}

          {/* 3. 卡片横幅图片 (如果有) */}
          {item.image && (
            <BouncyButton
              accessibilityRole="button"
              accessibilityLabel="查看封面图片"
              onPress={() => {
                const imageUrl = item.image?.trim();
                if (imageUrl) setPreviewImageUrl(imageUrl);
              }}
              className="px-5 my-3 rounded-lg overflow-hidden bg-transparent"
            >
              <Image
                fadeDuration={0}
                source={getCachedImageSource(item.image)}
                className="w-full h-[180px] rounded-lg"
                resizeMode="cover"
              />
            </BouncyButton>
          )}

          {/* 4. 预览正文 (若存在完整 HTML 内容，使用所选正文后端渲染，否则退回到摘要) */}
          <View className="px-5 mt-3 bg-transparent">
            {content ? (
              <ZhihuContent
                content={typeof content === 'string' ? content : undefined}
                contentArray={Array.isArray(content) ? content : undefined}
                objectId={item.id}
                type={isArticle ? 'article' : isPin ? 'pin' : 'answer'}
                progressive
                useNative={true}
              />
            ) : (
              <Text
                style={[
                  styles.excerptText,
                  { color: textColor, lineHeight: 28 },
                ]}
              >
                {getFeedExcerptText(item) || '暂无预览内容'}
              </Text>
            )}
          </View>

          {/* 4.5 查看全部评论大按钮 */}
          {!isVideo &&
            item.commentCount !== undefined &&
            item.commentCount > 0 && (
              <View className="px-5 mt-6 mb-2 bg-transparent">
                <BouncyButton
                  onPress={navigateToComments}
                  className="w-full h-12 rounded-xl flex-row items-center justify-center border"
                  style={{
                    borderColor: tintColor,
                    backgroundColor: `${tintColor}05`,
                  }}
                >
                  <CommentBubbleIcon size={16} color={tintColor} />
                  <Text
                    className="font-bold text-[14px]"
                    style={{ color: tintColor, marginLeft: 6 }}
                  >
                    查看全部 {formatCount(item.commentCount)} 条评论
                  </Text>
                </BouncyButton>
              </View>
            )}
        </Animated.View>

        {/* 5. 游客提示卡片 */}
        <Animated.View
          entering={
            Platform.OS === 'android'
              ? undefined
              : FadeInDown.delay(100).duration(500)
          }
          className="mx-5 mt-8 p-6 rounded-[24px] items-center border"
          style={{
            backgroundColor: cardBg,
            borderColor,
          }}
        >
          {/* 闪耀或探索图标 */}
          <View
            className="w-12 h-12 rounded-full items-center justify-center mb-4"
            style={{ backgroundColor: `${tintColor}12` }}
          >
            <Ionicons name="sparkles-outline" size={22} color={tintColor} />
          </View>
          <Text
            type="secondary"
            className="text-[13px] text-center mb-6 leading-5 px-3"
            style={{ color: secondaryTextColor }}
          >
            录后后可以发表精彩热评、点赞优质回答，并一键关注您喜爱的创作者哦~
          </Text>

          {/* 登录按钮 */}
          <BouncyButton
            onPress={() => router.push('/login')}
            className="w-full h-12 rounded-full items-center justify-center mb-3.5"
            style={{ backgroundColor: Colors[colorScheme].primarySolid }}
          >
            <Text className="text-base font-bold" style={{ color: onPrimary }}>
              立即登录参与互动
            </Text>
          </BouncyButton>

          {/* 返回首页 */}
          <BouncyButton
            onPress={() => router.back()}
            className="w-full h-11 rounded-full items-center justify-center border"
            style={{
              borderColor,
              backgroundColor: 'transparent',
            }}
          >
            <Text
              style={{ color: secondaryTextColor }}
              className="text-sm font-semibold"
            >
              继续以游客身份浏览首页
            </Text>
          </BouncyButton>
        </Animated.View>
      </ScrollView>
      {previewImageUrl && (
        <ImagePreviewModal
          visible
          imageUrls={[previewImageUrl]}
          onClose={() => setPreviewImageUrl(null)}
        />
      )}
    </GuestPreviewLayout>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
  },
  excerptText: {
    fontSize: 17,
    letterSpacing: 0.3,
  },
});
