import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  View as RawView,
  type ScrollViewInstance,
  StyleSheet,
  type ViewInstance,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getArticle,
  getContentCollectionMetadata,
  getDailyDetail,
} from '@/api/zhihu';
import { getAllContentCollectionStatus } from '@/api/zhihu/collection';
import {
  followColumn,
  getArticleColumnCard,
  unfollowColumn,
} from '@/api/zhihu/column';
import { recordReadHistory } from '@/api/zhihu/history';
import { followMember, unfollowMember } from '@/api/zhihu/member';
import { AnswerEndorsements } from '@/components/AnswerEndorsements';
import { BouncyButton } from '@/components/BouncyButton';
import { CollectionButton } from '@/components/CollectionButton';
import {
  CONTENT_ACTION_BAR_HEIGHT,
  ContentActionBar,
  getContentActionBarBottom,
} from '@/components/ContentActionBar';
import { ContentActionButton } from '@/components/ContentActionButton';
import { ContentDetailLoadingPreview } from '@/components/ContentDetailLoadingPreview';
import { DetailNavigationHeader } from '@/components/DetailNavigationHeader';
import { FollowButton } from '@/components/FollowButton';
import { ImagePreviewModal } from '@/components/ImagePreviewModal';
import { InitialContentReveal } from '@/components/InitialContentReveal';
import { Icon } from '@/components/icons/Icon';
import { MoreActionsButton } from '@/components/MoreActionsButton';
import { GlassNavigationButton } from '@/components/navigation/GlassNavigationButton';
import {
  nativeBackOptions,
  useNativeBackHeader,
} from '@/components/navigation/StackHeaderRow';
import { PageLoadingRing } from '@/components/PageLoadingRing';
import { QueryErrorView } from '@/components/QueryErrorView';
import { ReadingProgressNotice } from '@/components/ReadingProgressNotice';
import { SegmentedVoteCapsule } from '@/components/SegmentedVoteCapsule';
import { ShareMenu } from '@/components/ShareMenu';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, ThemedIcon, useThemeColor, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { iconSize } from '@/constants/iconSize';
import {
  usePaneDimensions,
  usePaneEntering,
} from '@/features/adaptive-layout/PaneContext';
import { PaneReadingToggle } from '@/features/adaptive-layout/PaneReadingToggle';
import { TitleTransitionTarget } from '@/features/adaptive-layout/TitleTransition';
import {
  isRichTextNativeAvailable,
  RICH_CONTENT_STALE_TIME,
  ZhihuContent,
} from '@/features/rich-content';
import { useAnswerHeaderState } from '@/hooks/useAnswerHeaderState';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import {
  DETAIL_NAVIGATION_HEIGHT,
  useDetailNavigationHeight,
} from '@/hooks/useDetailNavigationHeight';
import { useDoubleTapAction } from '@/hooks/useDoubleTapAction';
import { useOptimisticToggle } from '@/hooks/useOptimisticToggle';
import { useProgressiveTailInteraction } from '@/hooks/useProgressiveTailInteraction';
import { useReadingContentMeasurement } from '@/hooks/useReadingContentMeasurement';
import { useReadingInset } from '@/hooks/useReadingInset';
import { useReadingProgress } from '@/hooks/useReadingProgress';
import { useRichContentReadiness } from '@/hooks/useRichContentReadiness';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { useCollectionStore } from '@/store/useCollectionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import type { ZhihuArticle } from '@/types/zhihu';
import {
  type ContentDetailPreview,
  getContentDetailPreviewKey,
} from '@/utils/contentDetailPreview';
import { formatDate } from '@/utils/date';
import { getCachedImageSource } from '@/utils/imageSource';
import { keepImageUrls } from '@/utils/keepImageUrls';
import { htmlToPlainText } from '@/utils/plainText';
import { shouldRetryQuery } from '@/utils/query';

const ARTICLE_ACTION_BAR_OFFSET = 10;

/** 正文左右边距；算出正文宽度后可以直接排版，不用先等一次布局。 */
const BODY_PADDING = 15;

export default function ArticleDetail() {
  const queryClient = useQueryClient();
  const sessionVersion = useAuthStore(() => getAuthSessionVersion());
  const colorScheme = useColorScheme();
  const linkColor = useThemeColor({}, 'link');
  const { id, source } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const navigationHeight = useDetailNavigationHeight();
  const { enabled: nativeHeaderEnabled, titleWidth } = useNativeBackHeader();
  const nativeBack =
    nativeHeaderEnabled && navigationHeight === DETAIL_NAVIGATION_HEIGHT;
  const actionBarBottom = getContentActionBarBottom(
    insets.bottom,
    ARTICLE_ACTION_BAR_OFFSET,
  );
  const router = useRouter();

  const isDaily = source === 'daily';
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const preview = !isDaily
    ? queryClient.getQueryData<ContentDetailPreview>(
        getContentDetailPreviewKey('article', String(id ?? ''), sessionVersion),
      )
    : undefined;
  const textColor = Colors[colorScheme].text;

  const contentIdentity = `${isDaily ? 'daily' : 'article'}:${String(id ?? '')}`;
  const [openMenuIdentity, setOpenMenuIdentity] = useState<string | null>(null);
  const menuVisible = openMenuIdentity === contentIdentity;

  useEffect(() => {
    setOpenMenuIdentity((opened) =>
      opened === contentIdentity ? opened : null,
    );
  }, [contentIdentity]);

  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const readingInset = useReadingInset();
  const contentViewRef = useRef<ViewInstance>(null);

  // 1. 获取日报详情
  const {
    data: dailyData,
    isLoading: dailyLoading,
    isPending: dailyPending,
    isPaused: dailyPaused,
    isError: dailyError,
    refetch: refetchDaily,
  } = useQuery({
    queryKey: ['daily-article', id],
    queryFn: () => getDailyDetail(id as string),
    enabled: source === 'daily',
    retry: shouldRetryQuery,
  });

  // 2. 获取知乎普通文章详情
  const {
    data: zhihuData,
    isLoading: zhihuLoading,
    isPending: zhihuPending,
    isPaused: zhihuPaused,
    isError: zhihuError,
    refetch: refetchZhihu,
  } = useQuery({
    queryKey: ['zhihu-article', id],
    queryFn: async () => {
      const article = await getArticle(id as string);
      return keepImageUrls(
        queryClient.getQueryData<typeof article>(['zhihu-article', id]),
        article,
      );
    },
    enabled: source !== 'daily',
    staleTime: RICH_CONTENT_STALE_TIME,
    retry: shouldRetryQuery,
  });

  const isLoading = isDaily
    ? dailyLoading || (dailyPending && dailyPaused)
    : zhihuLoading || (zhihuPending && zhihuPaused);
  const data = isDaily ? dailyData : zhihuData;
  const isError = isDaily ? dailyError : zhihuError;
  const refetchContent = isDaily ? refetchDaily : refetchZhihu;
  const author = !isDaily ? zhihuData?.author : undefined;
  const authorAvatarUrl = author?.avatar_url;
  const articleHeader = useAnswerHeaderState(contentIdentity, contentIdentity);
  const headerBottom = useRef(Number.POSITIVE_INFINITY);
  const headerScroll = useRef({ id: contentIdentity, offset: 0, maxScroll: 0 });
  const [failedCover, setFailedCover] = useState<string>();
  const cover =
    !isDaily && typeof zhihuData?.title_image === 'string'
      ? zhihuData.title_image.trim()
      : '';
  const showCover = /^https?:\/\//i.test(cover) && failedCover !== cover;

  const articleContent = isDaily ? dailyData?.body : zhihuData?.content;
  const { width, fontScale } = usePaneDimensions();
  const entering = usePaneEntering();
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const lineHeightScale = useSettingsStore((state) => state.lineHeightScale);
  const autoSpacing = useSettingsStore((state) => state.autoSpacing);
  const renderer = useSettingsStore((state) => state.richContentRenderer);
  const nativeGeometry = useMemo(
    () =>
      renderer === 'native-v2' && isRichTextNativeAvailable()
        ? { width, fontScale, fontSizeScale, lineHeightScale, autoSpacing }
        : null,
    [renderer, width, fontScale, fontSizeScale, lineHeightScale, autoSpacing],
  );
  // iOS 没有验证过，仍等排版完成再淡入。
  const showBodyAtOnce = Platform.OS === 'android' && nativeGeometry !== null;
  const contentLayoutSource = useMemo(
    () => ({
      id: String(id ?? ''),
      isDaily,
      content: articleContent ?? '',
      nativeGeometry,
    }),
    [id, isDaily, articleContent, nativeGeometry],
  );
  const layout = useRichContentReadiness(contentLayoutSource);
  const tail = useProgressiveTailInteraction(contentIdentity);
  const contentLayoutReady = Boolean(articleContent) && layout.complete;
  const showContentFooter =
    !articleContent || !nativeGeometry || layout.complete;

  const readingProgress = useReadingProgress({
    contentKey: `${isDaily ? 'daily' : 'article'}:${String(id ?? '')}`,
    enabled: Boolean(id),
    ready: contentLayoutReady,
    layoutSource: nativeGeometry ? contentLayoutSource : undefined,
    scrollRef: scrollViewRef,
  });

  const handleContentSizeChange = useReadingContentMeasurement({
    enabled: Boolean(id && nativeGeometry),
    ready: contentLayoutReady,
    contentRef: contentViewRef,
    beginMeasurement: readingProgress.beginContentMeasurement,
    onContentSizeChange: readingProgress.onContentSizeChange,
  });

  const enableBrowseHistory = useSettingsStore((s) => s.enableBrowseHistory);

  useEffect(() => {
    if (enableBrowseHistory && id && !isDaily) {
      recordReadHistory({
        content_token: id as string,
        content_type: 'article',
      });
    }
  }, [enableBrowseHistory, id, isDaily]);

  // 3. 获取文章被收藏状态
  const { data: collectionStatus, isFetchedAfterMount } = useQuery({
    queryKey: ['article-collection-status', id],
    queryFn: () => getAllContentCollectionStatus(id as string, 'article'),
    enabled: !!id && !isDaily && !isLoading,
    staleTime: 60 * 1000, // 1 minute
  });

  const setCollectedStatus = useCollectionStore(
    (state) => state.setCollectedStatus,
  );

  const statusCollected = collectionStatus?.data?.some(
    (item) => item.is_favorited,
  );
  const storeCollected = useCollectionStore(
    (state) => state.collectedStatusMap[String(id)],
  );
  const activeCollected =
    storeCollected ??
    statusCollected ??
    getContentCollectionMetadata(data).isCollected;
  const storeCollectedRef = useRef(storeCollected);

  useEffect(() => {
    storeCollectedRef.current = storeCollected;
  }, [storeCollected]);

  useEffect(() => {
    if (
      collectionStatus &&
      id &&
      (isFetchedAfterMount || storeCollectedRef.current === undefined)
    ) {
      const activeCollected =
        collectionStatus?.data?.some((item) => item.is_favorited) || false;
      setCollectedStatus(id as string, activeCollected);
    }
  }, [collectionStatus, id, isFetchedAfterMount, setCollectedStatus]);

  // 4. 关注作者逻辑
  const followMutation = useOptimisticToggle<ZhihuArticle>({
    queryKey: ['zhihu-article', id],
    mutationFn: async () => {
      if (!author) throw new Error('文章尚未加载');
      if (author.is_following) {
        return unfollowMember(author.url_token || author.id);
      }
      return followMember(author.url_token || author.id);
    },
    isActive: author?.is_following,
    onUpdateCache: (old) => ({
      ...old,
      author: old.author
        ? {
            ...old.author,
            is_following: !old.author.is_following,
          }
        : old.author,
    }),
    successMessage: (isActive) => (isActive ? '已取消关注' : '已关注'),
  });

  // 5. 获取专栏卡片信息
  const { data: columnCard } = useQuery({
    queryKey: ['article-column-card', id],
    queryFn: () => getArticleColumnCard(id as string),
    enabled: !!id && !isDaily,
  });

  const { gesture: doubleTapVote, isDoubleTapEnabled } = useDoubleTapAction({
    id: String(id ?? ''),
    type: 'articles',
    commentType: 'article',
    voted: zhihuData?.relationship?.voting ?? 0,
    count: zhihuData?.voteup_count ?? 0,
    enabled: Boolean(id) && !isDaily && Boolean(zhihuData),
  });

  const primaryTransparent = useThemeColor({}, 'primaryTransparent');

  const columnFollowMutation = useOptimisticToggle<
    NonNullable<typeof columnCard>
  >({
    queryKey: ['article-column-card', id],
    isActive: columnCard?.is_following,
    mutationFn: async () => {
      if (!columnCard) return;
      if (columnCard.is_following) return unfollowColumn(columnCard.id);
      return followColumn(columnCard.id);
    },
    onUpdateCache: (old) => ({
      ...old,
      is_following: !old?.is_following,
    }),
    successMessage: (isActive) => (isActive ? '已取消关注' : '已关注专栏'),
  });

  const goToProfile = () => {
    const token = author?.url_token || author?.id;
    if (token) router.push(`/user/${token}`);
  };

  // Header Animation values
  const headerBgOpacity = scrollY.interpolate({
    inputRange: [0, 80],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const headerTitleOpacity = scrollY.interpolate({
    inputRange: [80, 140],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  if (isLoading && !data && preview) {
    return (
      <ContentDetailLoadingPreview
        type="article"
        preview={preview}
        onBack={() => router.back()}
        onOpenAuthor={(token) => router.push(`/user/${token}`)}
      />
    );
  }

  const headerHeight = insets.top + 56;
  const compactTitle = data ? (
    <Animated.View
      className={nativeBack ? undefined : 'flex-1 mx-4'}
      style={{
        opacity: headerTitleOpacity,
        width: nativeBack ? titleWidth : undefined,
      }}
      pointerEvents="none"
    >
      <Text
        className="text-[16px] font-bold text-center"
        numberOfLines={1}
        style={{ color: textColor }}
      >
        {data.title}
      </Text>
    </Animated.View>
  ) : (
    <View />
  );
  const openMore = () => setOpenMenuIdentity(contentIdentity);
  const header =
    !isDaily && data ? (
      <DetailNavigationHeader
        screenTitle="文章"
        title={data.title}
        collapsed={articleHeader.collapsed}
        progress={articleHeader.headerProgress}
        floatingActions
        onBack={() => router.back()}
        onMore={openMore}
        onTitlePress={() =>
          scrollViewRef.current?.scrollTo({ y: 0, animated: true })
        }
        author={
          author
            ? {
                name: author.name || '知乎用户',
                avatarUrl: authorAvatarUrl,
                onPress: goToProfile,
              }
            : undefined
        }
      />
    ) : (
      <>
        <Stack.Screen
          options={
            nativeBack
              ? nativeBackOptions(
                  data?.title || '正文',
                  compactTitle,
                  data ? openMore : undefined,
                  true,
                )
              : { headerShown: false, title: '正文' }
          }
        />
        <View
          className="flex-row items-center justify-between px-2.5 absolute left-0 right-0 z-50"
          style={{
            top: 0,
            paddingTop: insets.top,
            height: headerHeight,
            backgroundColor: 'transparent',
          }}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: Colors[colorScheme].backgroundSecondary,
                opacity: headerBgOpacity,
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: Colors[colorScheme].divider,
              },
            ]}
            pointerEvents="none"
          />

          {!nativeBack && (
            <>
              <GlassNavigationButton
                icon="back"
                accessibilityLabel="返回"
                onPress={() => router.back()}
                size={40}
              />
              <PaneReadingToggle color={Colors[colorScheme].textSecondary} />
              {data ? (
                <>
                  {compactTitle}

                  <MoreActionsButton onPress={openMore} />
                </>
              ) : null}
            </>
          )}
        </View>
      </>
    );

  if (!data) {
    return (
      <View className="flex-1">
        {header}
        {isLoading ? <PageLoadingRing /> : null}
        <View
          className="flex-1 justify-center items-center px-6"
          style={{ marginTop: headerHeight }}
        >
          {isLoading ? null : isError ? (
            <QueryErrorView
              message="正文加载失败"
              onRetry={() => void refetchContent()}
            />
          ) : (
            <>
              <Icon
                name="compass"
                size={48}
                color={Colors[colorScheme].textSecondary}
              />
              <Text className="text-base font-bold mt-4 mb-2">
                你似乎来到了没有知识存在的荒原
              </Text>
              <Text type="secondary" className="text-xs text-center mb-6">
                该文章可能已被删除、失效或暂不可见 喵~
              </Text>
              <BouncyButton
                onPress={() => router.back()}
                className="px-4 py-2 rounded-full"
                style={{ backgroundColor: primaryTransparent }}
              >
                <Text
                  className="text-xs font-bold"
                  style={{ color: linkColor }}
                >
                  返回上一页
                </Text>
              </BouncyButton>
            </>
          )}
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1">
      {header}
      <GestureDetector gesture={doubleTapVote}>
        <RawView collapsable={false} style={{ flex: 1 }}>
          <Animated.ScrollView
            ref={scrollViewRef}
            {...tail.scrollInteractionHandlers}
            // RN forwards a nullable ref, but its public prop type omits null.
            innerViewRef={contentViewRef as RefObject<ViewInstance>}
            className="flex-1"
            style={{
              backgroundColor: Colors[colorScheme].backgroundSecondary,
            }}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={showContentFooter}
            onScroll={Animated.event(
              [{ nativeEvent: { contentOffset: { y: scrollY } } }],
              {
                useNativeDriver: true,
                listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
                  const { contentOffset, contentSize, layoutMeasurement } =
                    event.nativeEvent;
                  readingProgress.onScroll(contentOffset.y);
                  if (!isDaily) {
                    const maxScroll = Math.max(
                      0,
                      contentSize.height - layoutMeasurement.height,
                    );
                    headerScroll.current = {
                      id: contentIdentity,
                      offset: contentOffset.y,
                      maxScroll,
                    };
                    articleHeader.onHeaderScroll(
                      contentIdentity,
                      contentOffset.y,
                      headerBottom.current,
                      maxScroll,
                      true,
                    );
                  }
                },
              },
            )}
            onLayout={readingProgress.onLayout}
            onContentSizeChange={handleContentSizeChange}
            onScrollEndDrag={readingProgress.commitProgress}
            onMomentumScrollEnd={readingProgress.commitProgress}
            contentContainerStyle={{
              paddingTop: isDaily ? 0 : insets.top + navigationHeight + 4,
              // 日报的头图保持通栏，留白放在下面的正文上。
              paddingHorizontal: isDaily ? 0 : readingInset,
              paddingBottom: isDaily
                ? 100 + insets.bottom
                : CONTENT_ACTION_BAR_HEIGHT + 24 + actionBarBottom,
            }}
          >
            {isDaily ? (
              <Pressable
                accessibilityRole={dailyData?.image ? 'button' : undefined}
                accessibilityLabel={
                  dailyData?.image ? '查看日报头图' : undefined
                }
                disabled={!dailyData?.image}
                onPress={() => {
                  const imageUrl = dailyData?.image?.trim();
                  if (imageUrl) setPreviewImageUrl(imageUrl);
                }}
                className="w-full h-[300px] relative"
              >
                <Image
                  fadeDuration={0}
                  source={getCachedImageSource(dailyData?.image)}
                  className="w-full h-full"
                />
                <View
                  pointerEvents="none"
                  className="absolute bottom-0 p-5 w-full"
                  style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
                >
                  <Text
                    className="text-[22px] font-bold"
                    style={{ color: '#ffffff' }}
                  >
                    {data.title}
                  </Text>
                  {dailyData?.image_source && (
                    <Text
                      className="text-right mt-2 text-[10px]"
                      style={{ color: 'rgba(255,255,255,0.7)' }}
                    >
                      {dailyData?.image_source}
                    </Text>
                  )}
                </View>
              </Pressable>
            ) : (
              <View
                className="px-5 pt-[10px] pb-1"
                onLayout={({ nativeEvent: { layout } }) => {
                  headerBottom.current = Math.max(
                    0,
                    layout.y + layout.height - insets.top - navigationHeight,
                  );
                  const scroll = headerScroll.current;
                  if (scroll.id === contentIdentity)
                    articleHeader.onHeaderScroll(
                      contentIdentity,
                      scroll.offset,
                      headerBottom.current,
                      scroll.maxScroll,
                      false,
                    );
                }}
              >
                {showCover ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="查看文章封面"
                    onPress={() => setPreviewImageUrl(cover)}
                    className="mb-4 overflow-hidden rounded-xl"
                  >
                    <Image
                      testID="article-cover"
                      source={getCachedImageSource(cover)}
                      style={{
                        width: '100%',
                        aspectRatio: 2.4,
                        maxHeight: 260,
                      }}
                      resizeMode="cover"
                      onError={() => setFailedCover(cover)}
                    />
                  </Pressable>
                ) : null}
                <TitleTransitionTarget id={String(id)}>
                  <Text
                    className="font-bold mb-5"
                    style={{ fontSize: 22, lineHeight: 32 }}
                  >
                    {data.title}
                  </Text>
                </TitleTransitionTarget>
                <View className="flex-row items-center justify-between gap-3 bg-transparent mt-2">
                  <BouncyButton
                    onPress={goToProfile}
                    className="flex-row items-center flex-1 bg-transparent"
                  >
                    <StableAvatar
                      uri={authorAvatarUrl}
                      className="w-11 h-11 rounded-full"
                    />
                    <View className="ml-3 flex-1 bg-transparent">
                      <Text className="text-base font-bold">
                        {author?.name}
                      </Text>
                      {author?.headline ? (
                        <Text
                          type="secondary"
                          className="text-[13px] text-tertiary dark:text-tertiary-dark mt-0.5"
                          numberOfLines={1}
                        >
                          {author.headline}
                        </Text>
                      ) : null}
                    </View>
                  </BouncyButton>
                  <FollowButton
                    following={Boolean(author?.is_following)}
                    loading={followMutation.isPending}
                    disabled={author?.is_following === undefined}
                    onPress={() => followMutation.mutate()}
                  />
                </View>
              </View>
            )}

            {/* Content Render */}
            <View
              className="bg-transparent mt-3"
              style={{
                paddingHorizontal: BODY_PADDING + (isDaily ? readingInset : 0),
              }}
            >
              {!isDaily && (
                <AnswerEndorsements endorsements={zhihuData?.endorsements} />
              )}
              <InitialContentReveal
                key={String(id)}
                ready={Boolean(articleContent) && layout.readable}
                immediate={showBodyAtOnce}
              >
                <ZhihuContent
                  suppressDoubleTapSelection={isDoubleTapEnabled}
                  content={articleContent}
                  objectId={id as string}
                  type="article"
                  variant={isDaily ? 'daily' : 'default'}
                  progressive
                  initialContentWidth={
                    width - (BODY_PADDING + readingInset) * 2
                  }
                  showFirstBlockAtOnce={showBodyAtOnce}
                  pauseProgressiveTail={entering}
                  canExpandProgressiveTail={tail.canExpandProgressiveTail}
                  onFirstContentLayout={layout.onFirstContentLayout}
                  onLayoutReady={layout.onLayoutReady}
                />
              </InitialContentReveal>
            </View>

            {/* Column Card section */}
            {showContentFooter && !isDaily && columnCard && (
              <View className="px-5 mt-8 mb-4 bg-transparent">
                <Text className="text-sm font-bold mb-3">收录于专栏</Text>
                <BouncyButton
                  onPress={() => router.push(`/column/${columnCard.id}`)}
                  className="flex-row items-center p-4 gap-3 rounded-xl border"
                  style={{
                    borderColor: Colors[colorScheme].border,
                    backgroundColor: Colors[colorScheme].surface,
                  }}
                >
                  <Image
                    fadeDuration={0}
                    source={getCachedImageSource(columnCard.image_url)}
                    className="w-12 h-12 rounded-lg"
                  />
                  <View className="flex-1 bg-transparent">
                    <Text className="text-base font-bold" numberOfLines={1}>
                      {columnCard.title}
                    </Text>
                    <Text
                      type="secondary"
                      className="text-xs mt-1"
                      numberOfLines={1}
                    >
                      {htmlToPlainText(columnCard.extra, {
                        singleLine: true,
                      }) ||
                        htmlToPlainText(columnCard.intro, {
                          singleLine: true,
                        }) ||
                        '知乎专栏'}
                    </Text>
                  </View>
                  <FollowButton
                    following={Boolean(columnCard.is_following)}
                    loading={columnFollowMutation.isPending}
                    onPress={(event) => {
                      event.stopPropagation();
                      columnFollowMutation.mutate();
                    }}
                  />
                </BouncyButton>
              </View>
            )}

            {/* Publish time and copyright notice for standard articles */}
            {showContentFooter && !isDaily && zhihuData?.created && (
              <View className="px-5">
                <Text type="secondary" className="text-[13px] mt-1 italic">
                  发布于 {formatDate(zhihuData.created)}
                </Text>
              </View>
            )}
          </Animated.ScrollView>
        </RawView>
      </GestureDetector>

      <ReadingProgressNotice
        visible={readingProgress.restoredOffset !== null}
        onBackToTop={readingProgress.scrollToTop}
        onDismiss={readingProgress.dismissRestoreNotice}
        bottomOffset={
          isDaily
            ? 20
            : CONTENT_ACTION_BAR_HEIGHT +
              24 +
              actionBarBottom -
              insets.bottom -
              ARTICLE_ACTION_BAR_OFFSET
        }
      />

      {/* Floating Footer Actions for Standard Articles */}
      {!isDaily && (
        <ContentActionBar
          bottomInset={insets.bottom}
          variant="islands"
          interactiveGlass
          shrinkLeading
          bottomOffset={ARTICLE_ACTION_BAR_OFFSET}
          leading={
            <SegmentedVoteCapsule
              id={id as string}
              count={zhihuData?.voteup_count ?? 0}
              voted={zhihuData?.relationship?.voting ?? 0}
              type="articles"
              allowCountShrink
            />
          }
          trailing={
            <View className="flex-row items-center bg-transparent">
              <CollectionButton
                id={id as string}
                type="article"
                isCollected={activeCollected}
                count={getContentCollectionMetadata(data).favlistsCount}
                countDisplay="corner"
              />
              <ContentActionButton
                accessibilityRole="button"
                accessibilityLabel="评论"
                accessibilityValue={{
                  text: `${zhihuData?.comment_count ?? 0} 条评论`,
                }}
                cornerCount={{
                  value:
                    (zhihuData?.comment_count ?? 0) > 0
                      ? zhihuData?.comment_count
                      : undefined,
                }}
                onPress={() => router.push(`/comments/${id}?type=article`)}
              >
                <ThemedIcon
                  name="message-circle"
                  size={iconSize.action}
                  colorType="secondary"
                />
              </ContentActionButton>
              <MoreActionsButton
                onPress={() => setOpenMenuIdentity(contentIdentity)}
              />
            </View>
          }
        />
      )}

      <ShareMenu
        visible={menuVisible}
        onClose={() => setOpenMenuIdentity(null)}
        type={isDaily ? 'daily' : 'article'}
        data={
          data
            ? {
                id: id as string,
                title: data.title,
                author: author?.name,
                authorHeadline: author?.headline,
                isCollected: isDaily ? undefined : activeCollected,
                url: isDaily
                  ? typeof dailyData?.share_url === 'string' &&
                    dailyData.share_url.trim()
                    ? dailyData.share_url
                    : `https://daily.zhihu.com/story/${id}`
                  : `https://zhuanlan.zhihu.com/p/${id}`,
              }
            : null
        }
      />

      {previewImageUrl && (
        <ImagePreviewModal
          visible
          imageUrls={[previewImageUrl]}
          onClose={() => setPreviewImageUrl(null)}
        />
      )}
    </View>
  );
}
