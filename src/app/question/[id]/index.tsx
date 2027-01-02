import { FlashList, type FlashListRef } from '@shopify/flash-list';
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { CanceledError } from 'axios';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import Reanimated, { useAnimatedScrollHandler } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasAuthenticationCookie } from '@/api/client';
import { getContentCollectionMetadata } from '@/api/zhihu';
import {
  type AnswerDetail,
  deleteAnswer,
  type QuestionAnswersResponse,
} from '@/api/zhihu/answer';
import { recordReadHistory } from '@/api/zhihu/history';
import { followMember, unfollowMember } from '@/api/zhihu/member';
import {
  followQuestion,
  getQuestion,
  getQuestionAnswers,
  QUESTION_ANSWERS_INCLUDE,
  unfollowQuestion,
  type ZhihuQuestionDetail,
} from '@/api/zhihu/question';
import {
  AnswerPreviewStage,
  AnswerSlideRow,
  useAnswerPreviewMotion,
} from '@/components/answerPreviewMotion';
import { BouncyButton } from '@/components/BouncyButton';
import { CardThumbnail } from '@/components/CardThumbnail';
import { CollapsedContentRow } from '@/components/CollapsedContentRow';
import { CollectionButton } from '@/components/CollectionButton';
import { ContentActionButton } from '@/components/ContentActionButton';
import { useContentCardSurface } from '@/components/contentCardSurface';
import {
  DetailNavigationHeader,
  useDetailNavigationHeight,
} from '@/components/DetailNavigationHeader';
import { FeedExcerpt } from '@/components/FeedExcerpt';
import { FollowButton } from '@/components/FollowButton';
import { Icon } from '@/components/icons/Icon';
import { LikeButton } from '@/components/LikeButton';
import { ListFooter } from '@/components/ListFooter';
import { ListRefreshControl } from '@/components/ListRefreshControl';
import { MoreActionsButton } from '@/components/MoreActionsButton';
import { PageLoadingRing } from '@/components/PageLoadingRing';
import { QueryErrorView } from '@/components/QueryErrorView';
import {
  QuestionDetailSummary,
  useShortQuestionDetail,
} from '@/components/QuestionDetailContent';
import { QuestionDetailSection } from '@/components/QuestionDetailSection';
import {
  QuestionDetailCard,
  QuestionDetailListContext,
  QuestionDetailTail,
} from '@/components/questionDetailFold';
import { QuestionReadReport } from '@/components/ReadReports';
import { ShareMenu } from '@/components/ShareMenu';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import { iconSize } from '@/constants/iconSize';
import {
  readingTitleSide,
  readingTitleStyle,
  readingTitleTop,
} from '@/constants/readingTitle';
import { usePaneSelection } from '@/features/adaptive-layout/reading';
import { TitleTransitionTarget } from '@/features/adaptive-layout/TitleTransition';
import { usePaneRouter as useRouter } from '@/features/adaptive-layout/usePaneRouter';
import { RICH_CONTENT_STALE_TIME } from '@/features/rich-content';
import { useContentListFilter } from '@/hooks/useContentListFilter';
import { useDetailHeaderState } from '@/hooks/useDetailHeaderState';
import { useListPreload } from '@/hooks/useListPreload';
import { useOptimisticToggle } from '@/hooks/useOptimisticToggle';
import { useReadingInset } from '@/hooks/useReadingInset';
import { useStableCallback } from '@/hooks/useStableCallback';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { useCollectionStore } from '@/store/useCollectionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { seedAnswerPreviewEntry } from '@/utils/answerPreviewEntry';
import { singleLine } from '@/utils/contentActions';
import { seedAnswerDetailFromList } from '@/utils/contentCache';
import { getTargetFilterSignals } from '@/utils/contentFilterSignals';
import { getCoverImage, stripImageLabels } from '@/utils/coverImage';
import { type FilteredListItem, isCollapsedGroup } from '@/utils/feedFilter';
import { formatCount } from '@/utils/formatCount';
import { seedGuestAnswerFromList } from '@/utils/guestAnswer';
import { isPaidContent } from '@/utils/paidContent';
import { htmlToPlainText } from '@/utils/plainText';
import { refreshInfiniteQuery } from '@/utils/query';
import { scrollListToTop } from '@/utils/scrollListToTop';
import { showToast } from '@/utils/toast';
import { getZhihuErrorMessage } from '@/utils/zhihuError';

const AnimatedFlashList = Reanimated.createAnimatedComponent(
  FlashList,
) as typeof FlashList;

type AnswerSort = 'default' | 'created';

const MORE_BUTTON_STYLE = { marginLeft: 'auto' } as const;

interface QuestionAnswerCardProps {
  item: AnswerDetail;
  questionId: string;
  questionTitle: string;
  isAtTop: () => boolean;
  sortBy: AnswerSort;
  isAuthenticated: boolean;
  sessionVersion: number;
  onMore: (item: AnswerDetail) => void;
}

/** The question list shows summaries; its reading mode starts after navigation. */
const QuestionAnswerCard = React.memo(function QuestionAnswerCard({
  item,
  questionId,
  questionTitle,
  isAtTop,
  sortBy,
  isAuthenticated,
  sessionVersion,
  onMore,
}: QuestionAnswerCardProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const secondaryColor = useThemeColor({}, 'textSecondary');
  const cover = useMemo(() => getCoverImage(item), [item]);
  const openMore = useStableCallback(() => onMore(item));
  const surface = useContentCardSurface({ radius: 12, gap: 10 });
  const selected = usePaneSelection('answers', item.id);
  const selectionColor = useThemeColor({}, 'primaryTransparent');
  const followMutation = useOptimisticToggle<
    InfiniteData<QuestionAnswersResponse, number | string>
  >({
    queryKey: [
      'question-answers',
      questionId,
      sortBy,
      isAuthenticated,
      sessionVersion,
    ],
    mutationFn: async () => {
      const authorId = item.author.url_token || item.author.id;
      if (!authorId) return;
      return item.author.is_following
        ? unfollowMember(authorId)
        : followMember(authorId);
    },
    isActive: item.author.is_following,
    onUpdateCache: (old) => ({
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        data: page.data.map((answer) =>
          answer.id.toString() === item.id.toString()
            ? {
                ...answer,
                author: {
                  ...answer.author,
                  is_following: !answer.author.is_following,
                },
              }
            : answer,
        ),
      })),
    }),
    successMessage: (isActive) => (isActive ? '已取消关注' : '已关注'),
  });
  const openAnswer = () => {
    if (sessionVersion !== getAuthSessionVersion()) return;
    const initialAnswer: AnswerDetail = {
      ...item,
      type: 'answer',
      question: {
        ...item.question,
        id: questionId,
        title: questionTitle,
        type: 'question',
      },
    };
    if (isAuthenticated) seedAnswerDetailFromList(queryClient, initialAnswer);
    else seedGuestAnswerFromList(queryClient, initialAnswer, sessionVersion);
    seedAnswerPreviewEntry(queryClient, initialAnswer);
    router.push({
      pathname: '/answer/[id]',
      params: {
        answerScene: 'question_feed',
        id: String(item.id),
        questionId,
        title: questionTitle,
        sortBy,
        // 问题页本身就是这道题的回答列表，再进一层预览列表像是原地重进。
        readingMode: 'detail',
        ...(Platform.OS === 'android' && isAtTop() && { fromQuestionTop: '1' }),
      },
    });
  };

  return (
    <View
      style={[surface, selected && { backgroundColor: selectionColor }]}
      className="p-4 pb-2 mx-1.5"
    >
      <View className="flex-row items-center mb-2 gap-2.5 bg-transparent">
        <BouncyButton
          accessibilityRole="button"
          accessibilityLabel={`查看 ${item.author.name} 的主页`}
          onPress={() => {
            const authorId = item.author.url_token || item.author.id;
            if (authorId)
              router.push({
                pathname: '/user/[id]',
                params: {
                  id: authorId,
                  avatar: item.author.avatar_url,
                  name: item.author.name,
                  ...(item.author.headline
                    ? { headline: item.author.headline }
                    : {}),
                },
              });
          }}
          className="flex-row flex-1 items-center bg-transparent"
        >
          <StableAvatar
            uri={item.author.avatar_url}
            className="w-[34px] h-[34px] rounded-[17px]"
          />
          <View className="flex-1 ml-2.5 bg-transparent">
            <Text className="text-[15px] font-bold">{item.author.name}</Text>
            {item.author.headline ? (
              <Text
                type="secondary"
                className="text-xs mt-0.5"
                numberOfLines={1}
              >
                {singleLine(item.author.headline)}
              </Text>
            ) : null}
          </View>
        </BouncyButton>
        {!item.relationship?.is_author ? (
          <FollowButton
            following={Boolean(item.author.is_following)}
            loading={followMutation.isPending}
            onPress={() => followMutation.mutate()}
          />
        ) : null}
      </View>
      <BouncyButton
        accessibilityRole="button"
        accessibilityLabel={`阅读 ${item.author.name} 的回答`}
        accessibilityState={selected ? { selected: true } : undefined}
        onPress={openAnswer}
        className="py-1"
      >
        <View className="flex-row bg-transparent">
          <View className="flex-1 bg-transparent">
            <FeedExcerpt
              html={
                (cover ? stripImageLabels(item.excerpt ?? '') : item.excerpt) ||
                item.content ||
                '点击阅读回答'
              }
              numberOfLines={3}
              paid={isPaidContent(item)}
            />
          </View>
          {cover ? <CardThumbnail key={cover} uri={cover} /> : null}
        </View>
      </BouncyButton>
      <View className="flex-row items-center bg-transparent">
        <LikeButton
          id={item.id}
          count={item.voteup_count}
          voted={item.relationship?.voting}
          type="answers"
          variant="ghost"
        />
        <CollectionButton
          id={item.id}
          type="answer"
          count={getContentCollectionMetadata(item).favlistsCount}
          isCollected={
            item.reaction?.relation?.faved ?? item.relationship?.is_favorited
          }
          variant="inline"
        />
        <ContentActionButton
          accessibilityRole="button"
          accessibilityLabel={`${item.comment_count} 条回答评论`}
          className="flex-row items-center py-1.5 px-3 rounded-full"
          onPress={() =>
            router.push({
              pathname: '/comments/[id]',
              params: {
                id: item.id,
                type: 'answer',
                count: item.comment_count,
              },
            })
          }
        >
          <Icon
            name="message-circle"
            size={iconSize.list}
            color={secondaryColor}
          />
          <Text type="secondary" className="ml-1 text-[13px] font-semibold">
            {formatCount(item.comment_count)}
          </Text>
        </ContentActionButton>
        <MoreActionsButton
          accessibilityLabel="回答更多操作"
          style={MORE_BUTTON_STYLE}
          onPress={openMore}
        />
      </View>
    </View>
  );
});

export default function QuestionDetail() {
  const { id, title: initialTitle } = useLocalSearchParams<{
    id: string;
    title?: string;
  }>();
  const router = useRouter();
  const listPreload = useListPreload(0.5);
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isAuthenticated = useAuthStore((state) =>
    hasAuthenticationCookie(state.cookies),
  );
  const sessionVersion = useAuthStore(() => getAuthSessionVersion());
  const secondaryTextColor = useThemeColor({}, 'textSecondary');
  const navigationHeight = insets.top + useDetailNavigationHeight();
  const queryClient = useQueryClient();
  const readingInset = useReadingInset();
  const {
    headerProgress,
    collapsed: headerCollapsed,
    scrollOffset,
    onScrollOffset,
    onHeaderLayout,
  } = useDetailHeaderState(id);
  const isAtTop = useCallback(() => scrollOffset.value === 0, [scrollOffset]);

  const [sortBy, setSortBy] = useState<AnswerSort>('default');
  const [menuSelection, setMenuSelection] = useState<{
    questionId: string;
    answer: AnswerDetail | null;
  } | null>(null);
  const openAnswerMenu = useCallback(
    (answer: AnswerDetail) => setMenuSelection({ questionId: id, answer }),
    [id],
  );
  const menuVisible = menuSelection !== null && menuSelection.questionId === id;
  const selectedAnswer = menuVisible ? (menuSelection?.answer ?? null) : null;

  React.useEffect(() => {
    setMenuSelection((selection) =>
      selection?.questionId === id ? selection : null,
    );
  }, [id]);

  const selectedAnswerCollected = useCollectionStore((state) =>
    selectedAnswer
      ? (state.collectedStatusMap[selectedAnswer.id.toString()] ??
        selectedAnswer.relationship?.is_favorited)
      : undefined,
  );

  const deleteMutation = useMutation({
    mutationFn: (answerId: string | number) => deleteAnswer(answerId),
    onMutate: () => ({ questionId: id }),
    onSuccess: (_result, _answerId, context) => {
      showToast('回答已删除喵！');
      void queryClient.invalidateQueries({
        queryKey: ['question-answers', context?.questionId || id],
      });
    },
    onError: (error: unknown) => {
      Alert.alert('删除失败', getZhihuErrorMessage(error));
    },
  });

  const confirmDeleteAnswer = (answerId: string | number) => {
    Alert.alert('确认删除', '确定要删除这个回答吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '确认删除',
        style: 'destructive',
        onPress: () => deleteMutation.mutate(answerId),
      },
    ]);
  };

  const flashListRef =
    useRef<FlashListRef<FilteredListItem<AnswerDetail>>>(null);
  const detailMotion = useAnswerPreviewMotion();
  const { motion, shiftBy, getViewport } = detailMotion;
  const detailList = useMemo(
    () => ({
      motion,
      shiftBy,
      getViewport,
      scrollTo: (offset: number) =>
        flashListRef.current?.scrollToOffset({ offset, animated: false }),
      viewTop: navigationHeight,
    }),
    [motion, shiftBy, getViewport, navigationHeight],
  );
  const {
    data: answersData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    refetch,
    isRefetching,
    isPending: answersPending,
    isError: answersError,
    error: answersFailure,
  } = useInfiniteQuery<
    QuestionAnswersResponse,
    Error,
    InfiniteData<QuestionAnswersResponse, number | string>,
    ['question-answers', string, AnswerSort, boolean, number],
    number | string
  >({
    queryKey: ['question-answers', id, sortBy, isAuthenticated, sessionVersion],
    queryFn: async ({ pageParam = 0, signal }) => {
      if (sessionVersion !== getAuthSessionVersion())
        throw new CanceledError('登录会话已切换');
      const result = await getQuestionAnswers(
        id,
        pageParam,
        sortBy,
        QUESTION_ANSWERS_INCLUDE,
        { signal },
      );
      if (sessionVersion !== getAuthSessionVersion())
        throw new CanceledError('登录会话已切换');
      return result;
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      if (lastPage.paging?.is_end) return undefined;
      return lastPage.paging?.next;
    },
  });

  const { filterItems, collapsedRowProps, resetCollapsed } =
    useContentListFilter(
      'question',
      JSON.stringify([id, sortBy, sessionVersion]),
    );

  const handleRefresh = useCallback(() => {
    resetCollapsed();
    return refreshInfiniteQuery(
      queryClient,
      ['question-answers', id, sortBy, isAuthenticated, sessionVersion],
      refetch,
    );
  }, [
    queryClient,
    id,
    sortBy,
    isAuthenticated,
    sessionVersion,
    refetch,
    resetCollapsed,
  ]);

  const answers = useMemo(() => {
    const all = answersData?.pages.flatMap((page) => page.data) || [];
    const seen = new Set<string>();
    return all.filter((item) => {
      const id = item?.id?.toString();
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [answersData]);
  const displayedAnswers = useMemo(
    () =>
      filterItems(
        answers,
        (item) => getTargetFilterSignals(item),
        (item) => String(item.id),
      ),
    [answers, filterItems],
  );

  const enableBrowseHistory = useSettingsStore((s) => s.enableBrowseHistory);

  const getShareLink = (answer: AnswerDetail) => {
    const aid = answer?.id;
    return `https://www.zhihu.com/question/${id}/answer/${aid}`;
  };

  const handleScroll = useAnimatedScrollHandler(
    (event) => {
      onScrollOffset(
        event.contentOffset.y,
        event.contentSize.height - event.layoutMeasurement.height,
      );
    },
    [onScrollOffset],
  );

  const linkColor = useThemeColor({}, 'link');
  const primaryTransparent = useThemeColor({}, 'primaryTransparent');
  const topicBackground = useThemeColor({}, 'backgroundTertiary');
  const headerColor = useThemeColor({}, 'backgroundSecondary');

  const {
    data: question,
    isLoading: qLoading,
    isError: questionError,
    error: questionFailure,
    refetch: refetchQuestion,
  } = useQuery({
    queryKey: ['question', id, isAuthenticated, sessionVersion],
    queryFn: async ({ signal }) => {
      if (sessionVersion !== getAuthSessionVersion())
        throw new CanceledError('登录会话已切换');
      const result = await getQuestion(id, undefined, { signal });
      if (sessionVersion !== getAuthSessionVersion())
        throw new CanceledError('登录会话已切换');
      return result;
    },
    staleTime: RICH_CONTENT_STALE_TIME,
  });

  const followMutation = useOptimisticToggle<ZhihuQuestionDetail>({
    queryKey: ['question', id, isAuthenticated, sessionVersion],
    isActive: question?.relationship?.is_following,
    mutationFn: async () => {
      if (question?.relationship?.is_following)
        return unfollowQuestion(id as string);
      return followQuestion(id as string);
    },
    onUpdateCache: (old) => ({
      ...old,
      relationship: {
        ...old?.relationship,
        is_following: !old?.relationship?.is_following,
      },
      follower_count: old.relationship?.is_following
        ? Math.max(0, (old.follower_count ?? 0) - 1)
        : (old.follower_count ?? 0) + 1,
    }),
    successMessage: (isActive) => (isActive ? '已取消关注' : '已关注问题'),
  });

  React.useEffect(() => {
    if (enableBrowseHistory && question?.id) {
      recordReadHistory({
        content_token: String(question.id),
        content_type: 'question',
      });
    }
  }, [enableBrowseHistory, question?.id]);

  const questionExcerpt = useMemo(
    () => htmlToPlainText(question?.excerpt),
    [question?.excerpt],
  );
  const shortDetail = useShortQuestionDetail(question?.detail);
  // Answers wait for the question, so the page has one wait, not two.
  const waiting = qLoading || answersPending;
  const [headerBottom, setHeaderBottom] = useState(0);
  const renderHeader = useMemo(
    () => (
      <View
        onLayout={({ nativeEvent }) =>
          setHeaderBottom(nativeEvent.layout.height)
        }
      >
        <QuestionDetailCard
          surface={{
            backgroundColor: headerColor,
            borderBottomLeftRadius: 20,
            borderBottomRightRadius: 20,
          }}
          className="pb-5"
          style={{
            paddingHorizontal: readingTitleSide,
            paddingTop: navigationHeight + readingTitleTop,
          }}
        >
          <TitleTransitionTarget
            id={String(id)}
            onLayout={({ nativeEvent }) => {
              const { y, height } = nativeEvent.layout;
              onHeaderLayout(Math.max(1, y + height - navigationHeight));
            }}
          >
            <View>
              <Text
                style={[readingTitleStyle, { marginHorizontal: readingInset }]}
              >
                {question?.title ||
                  initialTitle ||
                  (questionError ? '标题加载失败' : '加载中...')}
              </Text>
            </View>
          </TitleTransitionTarget>
          {qLoading && !question ? (
            <View className="h-[100px]" />
          ) : questionError && !question ? (
            <QueryErrorView
              compact
              message="问题详情加载失败"
              error={questionFailure}
              onRetry={() => void refetchQuestion()}
            />
          ) : (
            <>
              {question?.topics?.length ? (
                <View className="flex-row flex-wrap mt-3 gap-1.5">
                  {question.topics.map((topic) => (
                    <BouncyButton
                      key={topic.id}
                      accessibilityRole="button"
                      onPress={() => router.push(`/topic/${topic.id}`)}
                      style={{
                        backgroundColor: topicBackground,
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 6,
                      }}
                    >
                      <Text
                        type="secondary"
                        style={{ fontSize: 12, lineHeight: 18 }}
                      >
                        {topic.name}
                      </Text>
                    </BouncyButton>
                  ))}
                </View>
              ) : null}
              {question?.detail ? (
                // 不加圆角和裁剪：首字和「展开问题描述」贴着容器的角，会被切掉笔画
                <View className="mt-3">
                  {shortDetail.probe}
                  <QuestionDetailSection
                    key={question.id}
                    content={question.detail}
                    questionId={id as string}
                    summary={questionExcerpt}
                    foldable={!shortDetail.isShort}
                    renderToggle={(expanded, toggle) => (
                      <BouncyButton
                        accessibilityRole="button"
                        accessibilityLabel={
                          expanded ? '收起问题描述' : '展开问题描述'
                        }
                        onPress={toggle}
                        // 水波纹按钮默认 8dp 圆角并裁剪内容；左右各让出 8dp，文字不碰圆角
                        className="flex-row items-center self-start py-1 mt-1 gap-1 -mx-2 px-2"
                      >
                        <Text
                          style={{
                            color: linkColor,
                            fontSize: 13,
                            lineHeight: 20,
                          }}
                        >
                          {expanded ? '收起问题描述' : '展开问题描述'}
                        </Text>
                        <Icon
                          name={expanded ? 'chevron-up' : 'chevron-down'}
                          size={13}
                          color={linkColor}
                        />
                      </BouncyButton>
                    )}
                  />
                </View>
              ) : questionExcerpt ? (
                <View className="mt-3">
                  <QuestionDetailSummary text={questionExcerpt} />
                </View>
              ) : null}
              <QuestionDetailTail>
                {question ? (
                  <Text
                    type="tertiary"
                    // 直接全文显示的描述自带段后间距，不再叠加一份
                    className={
                      question.detail && shortDetail.isShort
                        ? undefined
                        : 'mt-4'
                    }
                    style={{ fontSize: 12, lineHeight: 18 }}
                  >
                    {formatCount(question.follower_count)} 关注 ·{' '}
                    {formatCount(question.visit_count)} 浏览
                  </Text>
                ) : null}
                <View className="flex-row flex-wrap items-center mt-3.5 gap-2">
                  <FollowButton
                    following={Boolean(question?.relationship?.is_following)}
                    loading={followMutation.isPending}
                    accessibilityLabel={
                      question?.relationship?.is_following
                        ? '取消关注问题'
                        : '关注问题'
                    }
                    onPress={() => followMutation.mutate()}
                  />
                  <ContentActionButton
                    accessibilityRole="button"
                    accessibilityLabel={`${question?.comment_count || 0} 条问题评论`}
                    className="flex-row items-center justify-center gap-1.5"
                    style={{ minHeight: 34, paddingHorizontal: 6 }}
                    onPress={() =>
                      router.push({
                        pathname: '/comments/[id]',
                        params: {
                          id,
                          type: 'question',
                          count: question?.comment_count || 0,
                        },
                      })
                    }
                  >
                    <Icon
                      name="message-circle"
                      size={iconSize.list}
                      color={secondaryTextColor}
                    />
                    <Text
                      type="secondary"
                      style={{ fontSize: 13, lineHeight: 20 }}
                    >
                      {formatCount(question?.comment_count)} 评论
                    </Text>
                  </ContentActionButton>
                  <View className="flex-1" />
                  <ContentActionButton
                    accessibilityRole="button"
                    onPress={() => router.push(`/question/write/${id}`)}
                    style={{
                      minHeight: 34,
                      paddingHorizontal: 15,
                      paddingVertical: 6,
                      borderRadius: 20,
                      backgroundColor: primaryTransparent,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        lineHeight: 21,
                        fontWeight: '600',
                        color: linkColor,
                      }}
                    >
                      写回答
                    </Text>
                  </ContentActionButton>
                </View>
              </QuestionDetailTail>
            </>
          )}
        </QuestionDetailCard>
        <QuestionDetailTail>
          <View className="mx-5 flex-row justify-between items-center py-3.5 mb-1">
            <Text style={{ fontSize: 15, lineHeight: 22, fontWeight: '600' }}>
              {question ? `${question.answer_count || 0} 个回答` : '回答'}
            </Text>
            <View className="flex-row items-center gap-4">
              <BouncyButton
                accessibilityRole="button"
                accessibilityState={{ selected: sortBy === 'default' }}
                onPress={() => setSortBy('default')}
                className="py-1"
              >
                <Text
                  type={sortBy === 'default' ? 'default' : 'secondary'}
                  style={{
                    fontSize: 13,
                    lineHeight: 20,
                    fontWeight: sortBy === 'default' ? '600' : '400',
                  }}
                >
                  默认
                </Text>
              </BouncyButton>
              <BouncyButton
                accessibilityRole="button"
                accessibilityState={{ selected: sortBy === 'created' }}
                onPress={() => setSortBy('created')}
                className="py-1"
              >
                <Text
                  type={sortBy === 'created' ? 'default' : 'secondary'}
                  style={{
                    fontSize: 13,
                    lineHeight: 20,
                    fontWeight: sortBy === 'created' ? '600' : '400',
                  }}
                >
                  时间
                </Text>
              </BouncyButton>
            </View>
          </View>
        </QuestionDetailTail>
      </View>
    ),
    [
      qLoading,
      question,
      questionExcerpt,
      id,
      initialTitle,
      navigationHeight,
      readingInset,
      onHeaderLayout,
      sortBy,
      followMutation.mutate,
      followMutation.isPending,
      shortDetail.isShort,
      shortDetail.probe,
      linkColor,
      headerColor,
      primaryTransparent,
      secondaryTextColor,
      topicBackground,
      questionError,
      questionFailure,
      refetchQuestion,
      router.push,
    ],
  );

  return (
    <View type="default" className="flex-1">
      <QuestionReadReport
        questionId={id}
        sessionVersion={sessionVersion}
        ready={String(question?.id ?? '') === id}
      />
      <ShareMenu
        visible={menuVisible}
        onClose={() => setMenuSelection(null)}
        type={selectedAnswer ? 'answer' : 'question'}
        data={
          selectedAnswer
            ? {
                id: selectedAnswer.id,
                questionId: id,
                title: question?.title || initialTitle,
                author: selectedAnswer.author?.name,
                authorHeadline: selectedAnswer.author?.headline,
                isCollected: selectedAnswerCollected,
                url: getShareLink(selectedAnswer),
              }
            : {
                id,
                title: question?.title || initialTitle,
                url: `https://www.zhihu.com/question/${id}`,
              }
        }
        additionalOptions={
          !selectedAnswer
            ? [
                {
                  key: 'question-log',
                  icon: 'history',
                  label: '查看问题日志',
                  onPress: () => router.push(`/question/${id}/log`),
                },
              ]
            : selectedAnswer.relationship?.is_author
              ? [
                  {
                    key: 'edit',
                    icon: 'edit',
                    label: '编辑回答',
                    onPress: () =>
                      router.push(
                        `/question/write/${selectedAnswer.question?.id || id}`,
                      ),
                  },
                  {
                    key: 'delete',
                    icon: 'trash',
                    label: '删除回答',
                    destructive: true,
                    disabled: deleteMutation.isPending,
                    onPress: () => confirmDeleteAnswer(selectedAnswer.id),
                  },
                ]
              : []
        }
      />

      <View className="flex-1">
        <DetailNavigationHeader
          screenTitle="问题"
          title={question?.title || initialTitle || '问题'}
          collapsed={headerCollapsed}
          progress={headerProgress}
          onBack={() => router.back()}
          onMore={() => setMenuSelection({ questionId: id, answer: null })}
          floatingActions
          onTitlePress={() => scrollListToTop(flashListRef.current)}
        />

        <QuestionDetailListContext.Provider value={detailList}>
          <AnswerPreviewStage stage={detailMotion.stage} veilInset={0}>
            <AnimatedFlashList<FilteredListItem<AnswerDetail>>
              ref={flashListRef}
              renderScrollComponent={detailMotion.renderScrollComponent}
              contentContainerStyle={{
                paddingBottom: detailMotion.extraBottom,
              }}
              onScroll={handleScroll}
              data={qLoading ? [] : displayedAnswers}
              extraData={collapsedRowProps}
              // 回答只在底部追加，不需要保持可见位置。FlashList v2 默认开启时，切换
              // 排序会把页面滚到旧首条回答在新顺序里的位置，再随实测高度来回跳。
              // 收起问题描述时移动列表用的是 useAnswerPreviewMotion 自带的锚点。
              maintainVisibleContentPosition={{ disabled: true }}
              ListHeaderComponent={renderHeader}
              renderItem={({ item, index }) => (
                <AnswerSlideRow index={index}>
                  {isCollapsedGroup(item) ? (
                    <CollapsedContentRow group={item} {...collapsedRowProps} />
                  ) : (
                    <QuestionAnswerCard
                      item={item}
                      questionId={id}
                      isAtTop={isAtTop}
                      questionTitle={question?.title || initialTitle || '问题'}
                      sortBy={sortBy}
                      isAuthenticated={isAuthenticated}
                      sessionVersion={sessionVersion}
                      onMore={openAnswerMenu}
                    />
                  )}
                </AnswerSlideRow>
              )}
              keyExtractor={(item) =>
                isCollapsedGroup(item) ? item.groupKey : `ans-${item.id}`
              }
              getItemType={(item) =>
                isCollapsedGroup(item) ? 'collapsed' : 'answer'
              }
              onEndReached={() =>
                hasNextPage &&
                !isFetchingNextPage &&
                !isFetchNextPageError &&
                fetchNextPage()
              }
              {...listPreload}
              ListEmptyComponent={
                waiting ? null : answersError ? (
                  <AnswerSlideRow index={0}>
                    <QueryErrorView
                      message="回答列表加载失败"
                      error={answersFailure}
                      onRetry={() => void refetch()}
                    />
                  </AnswerSlideRow>
                ) : (
                  <AnswerSlideRow index={0}>
                    <Text
                      type="secondary"
                      className="text-center mt-16 text-sm"
                    >
                      {answers.length > 0 ? '回答已按设置隐藏' : '暂无回答'}
                    </Text>
                  </AnswerSlideRow>
                )
              }
              ListFooterComponent={
                <AnswerSlideRow index={Number.POSITIVE_INFINITY}>
                  <ListFooter
                    cardGap={10}
                    count={displayedAnswers.length}
                    endTextFrom={3}
                    loading={isFetchingNextPage}
                    hasMore={hasNextPage}
                    failed={isFetchNextPageError}
                    failedText="更多回答加载失败"
                    onRetry={() => void fetchNextPage()}
                  />
                </AnswerSlideRow>
              }
              refreshControl={
                <ListRefreshControl
                  loading={qLoading || answersPending}
                  onRefresh={handleRefresh}
                  refreshing={isRefetching}
                  indicatorTop={navigationHeight + 14}
                  gapAbove={4}
                  gapColor={headerColor}
                />
              }
            />
          </AnswerPreviewStage>
        </QuestionDetailListContext.Provider>
        {waiting ? <PageLoadingRing clearOf={headerBottom} /> : null}
      </View>

      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </View>
  );
}
