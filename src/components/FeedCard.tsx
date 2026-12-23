import { useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Text as NativeText,
  Platform,
  View as RNView,
  type ViewInstance,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { hasAuthenticationCookie } from '@/api/client';
import {
  type FeedAuthor,
  type FeedItem,
  getVoteSuccessMessage,
  voteContent,
} from '@/api/zhihu';
import {
  FeedCardActionRow,
  FeedTextTarget,
} from '@/components/FeedCardActionRow';
import type { ActionSheetOption } from '@/components/overlays/ActionSheet';
import { PaidTag } from '@/components/PaidTag';
import { useIsTwoPaneLayout } from '@/features/adaptive-layout/PaneContext';
import { usePaneSelection } from '@/features/adaptive-layout/reading';
import {
  useTitleTransition,
  useTitleTransitionSource,
} from '@/features/adaptive-layout/TitleTransition';
import { usePaneRouter as useRouter } from '@/features/adaptive-layout/usePaneRouter';
import { useContentActions } from '@/hooks/useContentActions';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { useCollectionStore } from '@/store/useCollectionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { seedAnswerPreviewEntry } from '@/utils/answerPreviewEntry';
import {
  type AnswerReadingContext,
  getAnswerReadingRouteParams,
} from '@/utils/answerReadingContext';
import type { ContentShareData } from '@/utils/contentActions';
import {
  seedRichContentFromFeedItem,
  updateContentInteractionCaches,
} from '@/utils/contentCache';
import { seedContentDetailPreview } from '@/utils/contentDetailPreview';
import { createGuestPreviewParams } from '@/utils/guestPreview';
import { ImpactFeedbackStyle, impactAsync } from '@/utils/haptics';
import { getCachedImageSource } from '@/utils/imageSource';
import { getFeedExcerptText } from '@/utils/plainText';
import { getQuestionSummary } from '@/utils/questionSummary';
import { getRecommendFeedbackTarget } from '@/utils/recommendFeedback';
import { showToast } from '@/utils/toast';
import { getZhihuErrorMessage } from '@/utils/zhihuError';
import { BouncyButton } from './BouncyButton';
import { CustomContextMenu, type MenuOption } from './CustomContextMenu';
import { useContentCardSurface } from './contentCardSurface';
import { FeedCardPreview } from './FeedCardPreview';
import { FeedExcerpt, hasFeedExcerptText } from './FeedExcerpt';
import { type ShareContentType, ShareMenu } from './ShareMenu';
import { Text, useThemeColor, View } from './Themed';

function FeedThumbnail({ uri }: { uri: string }) {
  const manual = useSettingsStore(
    (state) => state.imageLoadingMode === 'manual',
  );
  const [requested, setRequested] = useState(false);
  const backgroundColor = useThemeColor({}, 'controlBackground');
  const frame = 'w-[100px] h-[75px] rounded-md ml-2.5 mt-1';
  if (manual && !requested) {
    return (
      <BouncyButton
        accessibilityRole="button"
        accessibilityLabel="加载缩略图"
        onPress={() => setRequested(true)}
        className={`${frame} items-center justify-center`}
        style={{ backgroundColor }}
      >
        <Text type="secondary" className="text-xs">
          加载图片
        </Text>
      </BouncyButton>
    );
  }
  return (
    <Animated.Image
      fadeDuration={0}
      source={getCachedImageSource(uri)}
      className={frame}
    />
  );
}

interface FeedCardProps {
  item: FeedItem;
  tab?: string;
  answerContext?: AnswerReadingContext;
  onUninterested?: (item: FeedItem) => Promise<void>;
}

function FeedPreviewMenu({
  item,
  type,
  data,
  feedbackOptions,
  options,
  ...menuProps
}: Omit<
  React.ComponentProps<typeof CustomContextMenu>,
  'visible' | 'previewContent'
> & {
  item: FeedItem;
  type: ShareContentType;
  data: ContentShareData;
  feedbackOptions: ActionSheetOption[];
}) {
  const { actions } = useContentActions({
    type,
    data,
    additionalOptions: feedbackOptions,
  });
  return (
    <CustomContextMenu
      {...menuProps}
      visible
      previewContent={<FeedCardPreview item={item} />}
      options={[
        ...options,
        ...actions.map((action) => ({
          key: action.key,
          title: action.label,
          icon: action.icon,
          iconFamily: action.iconFamily,
          iconSolid: action.iconSolid,
          isDestructive: action.destructive,
          disabled: action.disabled,
          onPress: action.onPress,
        })),
      ]}
    />
  );
}

function areFeedContentEqual(
  previous: FeedItem['content'],
  next: FeedItem['content'],
): boolean {
  if (previous === next) return true;
  if (!Array.isArray(previous) || !Array.isArray(next)) return false;
  if (previous.length !== next.length) return false;

  return previous.every((previousSegment, index) => {
    const nextSegment = next[index];
    return (
      previousSegment === nextSegment ||
      (previousSegment.type === nextSegment.type &&
        previousSegment.content === nextSegment.content &&
        previousSegment.url === nextSegment.url &&
        previousSegment.data_draft_title === nextSegment.data_draft_title &&
        previousSegment.data_draft_cover === nextSegment.data_draft_cover &&
        previousSegment.thumbnail === nextSegment.thumbnail)
    );
  });
}

function areFeedTopicsEqual(
  previous: FeedItem['topics'],
  next: FeedItem['topics'],
): boolean {
  if (previous === next) return true;
  if (!previous || !next || previous.length !== next.length) return false;
  return previous.every(
    (topic, index) =>
      topic.id === next[index]?.id && topic.name === next[index]?.name,
  );
}

function areFeedCardPropsEqual(
  previous: Readonly<FeedCardProps>,
  next: Readonly<FeedCardProps>,
): boolean {
  if (
    previous.tab !== next.tab ||
    previous.onUninterested !== next.onUninterested ||
    previous.answerContext?.scene !== next.answerContext?.scene ||
    previous.answerContext?.memberId !== next.answerContext?.memberId ||
    previous.answerContext?.memberSort !== next.answerContext?.memberSort
  )
    return false;
  const previousItem = previous.item;
  const nextItem = next.item;
  if (previousItem === nextItem) return true;

  return (
    previousItem.id === nextItem.id &&
    previousItem.isIdStable === nextItem.isIdStable &&
    previousItem.type === nextItem.type &&
    previousItem.videoSource === nextItem.videoSource &&
    previousItem.title === nextItem.title &&
    previousItem.titleString === nextItem.titleString &&
    previousItem.questionId === nextItem.questionId &&
    previousItem.actionText === nextItem.actionText &&
    previousItem.hideAuthor === nextItem.hideAuthor &&
    previousItem.excerpt === nextItem.excerpt &&
    previousItem.excerptIsPlainText === nextItem.excerptIsPlainText &&
    areFeedContentEqual(previousItem.content, nextItem.content) &&
    previousItem.created_time === nextItem.created_time &&
    previousItem.updated_time === nextItem.updated_time &&
    previousItem.image === nextItem.image &&
    previousItem.voteCount === nextItem.voteCount &&
    previousItem.commentCount === nextItem.commentCount &&
    previousItem.favlistsCount === nextItem.favlistsCount &&
    previousItem.answerCount === nextItem.answerCount &&
    previousItem.followerCount === nextItem.followerCount &&
    previousItem.isCollected === nextItem.isCollected &&
    previousItem.voted === nextItem.voted &&
    previousItem.answerType === nextItem.answerType &&
    previousItem.contentNeedTruncated === nextItem.contentNeedTruncated &&
    previousItem.actor?.id === nextItem.actor?.id &&
    previousItem.actor?.url_token === nextItem.actor?.url_token &&
    previousItem.actor?.name === nextItem.actor?.name &&
    previousItem.actor?.avatar === nextItem.actor?.avatar &&
    previousItem.author.id === nextItem.author.id &&
    previousItem.author.url_token === nextItem.author.url_token &&
    previousItem.author.name === nextItem.author.name &&
    previousItem.author.avatar === nextItem.author.avatar &&
    previousItem.author.headline === nextItem.author.headline &&
    areFeedTopicsEqual(previousItem.topics, nextItem.topics)
  );
}

const FeedCardComponent = ({
  item,
  tab,
  answerContext,
  onUninterested,
}: FeedCardProps) => {
  const router = useRouter();
  const transitionTitle = useTitleTransition();
  const titleRef = useRef<ViewInstance>(null);
  // A preview list fades in as a whole and has no title for the card's title
  // to land on; a two-pane selection always opens the answer detail.
  const answerReadingMode = useSettingsStore(
    (state) => state.answerReadingMode,
  );
  const twoPane = useIsTwoPaneLayout();
  const answerOpensPreviewList =
    answerReadingMode === 'preview-list' && !twoPane;
  const queryClient = useQueryClient();
  const cookies = useAuthStore((state) => state.cookies);
  const [menuVisible, setMenuVisible] = useState(false);
  const isQuestionType = item.type === 'questions';
  const isPinType = item.type === 'pins';
  const isVideoType = item.type === 'videos';
  const performanceMode = useSettingsStore((state) => state.performanceMode);
  const textOnly =
    performanceMode &&
    (tab === 'recommend' || tab === 'following') &&
    !isPinType &&
    !isVideoType;
  const typeLabel = isQuestionType
    ? '问题'
    : item.type === 'articles'
      ? '文章'
      : '回答';
  const engagementType: 'answers' | 'articles' | 'pins' | null =
    item.type === 'answers' || item.type === 'articles' || item.type === 'pins'
      ? item.type
      : null;
  const isGuest = !cookies;
  const surface = useContentCardSurface({ radius: 12, gap: 8 });
  const selected = usePaneSelection(item.type, item.id);
  const nameColor = useThemeColor({}, 'text');
  const selectionColor = useThemeColor({}, 'primaryTransparent');
  const topicBackground = useThemeColor({}, 'controlBackground');

  const [voted, setVoted] = useState(item.voted || 0);
  const [voteCount, setVoteCount] = useState(item.voteCount || 0);
  const session = useAuthStore(() => getAuthSessionVersion());
  const identity = `${session}:${item.type}:${item.videoSource || ''}:${item.id}`;
  const titleSource = useTitleTransitionSource(identity);
  const currentIdentityRef = useRef(identity);
  currentIdentityRef.current = identity;
  const [pendingVotes, setPendingVotes] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const pendingVotesRef = useRef(pendingVotes);

  const itemIdStr = item.id != null ? item.id.toString() : '';
  const storeCollected = useCollectionStore((state) =>
    itemIdStr ? state.collectedStatusMap[itemIdStr] : undefined,
  );

  const cleanTitle =
    typeof item.title === 'string' ? item.title : item.titleString || '';
  const sourceTitle = (
    <Text
      className="text-[16px] font-bold leading-6 text-foreground dark:text-foreground-dark"
      numberOfLines={2}
    >
      {item.answerType === 'PAID' ? <PaidTag /> : null}
      {item.title}
    </Text>
  );
  const authorAvatarSource = useMemo(
    () => (textOnly ? undefined : getCachedImageSource(item.author.avatar)),
    [item.author.avatar, textOnly],
  );
  const authorId = item.author.url_token || item.author.id;
  const authorLabel = item.hideAuthor ? item.actionText : item.author.name;
  const openMember = (member: FeedAuthor) =>
    router.push({
      pathname: '/user/[id]',
      params: {
        id: member.url_token || member.id,
        avatar: member.avatar,
        name: member.name,
        ...(member.headline ? { headline: member.headline } : {}),
      },
    });
  const openAuthor = () => openMember(item.author);
  // One person per card gets a picture: whoever brought it into the feed. The
  // writer of something they only liked is named where the excerpt starts.
  const actor = textOnly ? undefined : item.actor;
  const actorAvatarSource = useMemo(
    () => (actor ? getCachedImageSource(actor.avatar) : undefined),
    [actor],
  );
  const namesWriterInExcerpt =
    actor !== undefined &&
    !item.hideAuthor &&
    hasFeedExcerptText(
      item.excerpt,
      item.type === 'pins' && Array.isArray(item.content)
        ? item.content
        : undefined,
    );
  const excerptPrefix = namesWriterInExcerpt ? (
    <NativeText
      accessibilityRole={authorId ? 'link' : undefined}
      style={{ color: nameColor, fontWeight: '600' }}
      onPress={
        authorId
          ? (event) => {
              event.stopPropagation();
              openAuthor();
            }
          : undefined
      }
    >
      {item.author.name}：
    </NativeText>
  ) : undefined;
  const isAuthenticated = hasAuthenticationCookie(cookies);

  useEffect(() => {
    if (isGuest) return;

    // FeedCard is shared by the home feed, search, topic and user pages.
    // Prewarm the matching detail cache for every source as soon as a card
    // with reusable inline content is mounted.
    seedRichContentFromFeedItem(queryClient, item, isAuthenticated);
  }, [isAuthenticated, isGuest, item, queryClient]);

  const openDetail = () => {
    if (isVideoType) {
      router.push({
        pathname: '/video/[id]',
        params: {
          id: item.id,
          title: cleanTitle,
          source: item.videoSource || 'zvideo',
        },
      });
      return;
    }
    if (isGuest) {
      router.push({
        pathname: '/guest/detail',
        params: createGuestPreviewParams(
          queryClient,
          item,
          getAuthSessionVersion(),
          Platform.OS,
        ),
      });
      return;
    }

    // FeedCard 可能来自首页、搜索、用户页或话题页。把卡片已有的正文
    // 写入统一详情缓存，避免只有首页 queryFn 执行时才能享受到加速。
    seedRichContentFromFeedItem(queryClient, item, isAuthenticated);

    if (item.type === 'articles' || item.type === 'pins') {
      seedContentDetailPreview(
        queryClient,
        item.type === 'articles' ? 'article' : 'pin',
        item,
      );
    }

    const params = {
      id: item.id,
      title: cleanTitle,
      questionId: item.questionId,
      ...(tab ? { source: 'feed', tab } : {}),
    };
    if (item.type === 'answers') {
      seedAnswerPreviewEntry(queryClient, item);
      router.push({
        pathname: '/answer/[id]',
        params: {
          ...params,
          ...getAnswerReadingRouteParams(
            answerContext ||
              (tab === 'recommend' || tab === 'local'
                ? { scene: 'recommend' }
                : undefined),
          ),
        },
      });
    } else if (item.type === 'articles') {
      router.push({ pathname: '/article/[id]', params });
    } else if (item.type === 'pins') {
      router.push({ pathname: '/pin/[id]', params });
    } else {
      router.push({ pathname: '/question/[id]', params });
    }
  };

  const openDetailWithTitle = () => {
    // Guest previews have no shared title target. The route owns their entrance.
    if (isGuest || Platform.OS !== 'android') {
      openDetail();
      return;
    }
    transitionTitle(
      titleRef,
      String(item.type === 'articles' ? item.id : item.questionId || item.id),
      cleanTitle,
      () => {
        if (currentIdentityRef.current === identity) openDetail();
      },
      () => currentIdentityRef.current === identity,
      titleSource.onSourceHiddenChange,
      sourceTitle,
    );
  };

  const [previewVisible, setPreviewVisible] = useState(false);
  const containerRef = useRef<ViewInstance>(null);
  const [originLayout, setOriginLayout] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // A recycled FlashList cell gets another item: reset local reactions and
  // overlays while rendering, not in an effect. An effect commits the old
  // item first and schedules one more update per recycled card; during a
  // large page append those updates chain with FlashList's layout updates
  // until React aborts with "Maximum update depth exceeded".
  const [syncedItem, setSyncedItem] = useState({
    identity,
    voted: item.voted,
    voteCount: item.voteCount,
  });
  if (
    syncedItem.identity !== identity ||
    syncedItem.voted !== item.voted ||
    syncedItem.voteCount !== item.voteCount
  ) {
    setSyncedItem({ identity, voted: item.voted, voteCount: item.voteCount });
    setVoted(item.voted || 0);
    setVoteCount(item.voteCount || 0);
    if (syncedItem.identity !== identity) {
      setMenuVisible(false);
      setPreviewVisible(false);
      setOriginLayout(null);
    }
  }
  const shareType: ShareContentType =
    item.type === 'answers'
      ? 'answer'
      : item.type === 'articles'
        ? 'article'
        : item.type === 'pins'
          ? 'pin'
          : item.type === 'questions'
            ? 'question'
            : 'video';
  const shareData = {
    id: item.id,
    title: cleanTitle,
    author: item.author.name,
    authorHeadline: item.author.headline,
    questionId: item.questionId,
    isCollected: storeCollected ?? item.isCollected,
  };
  const feedbackOptions: ActionSheetOption[] =
    isAuthenticated && onUninterested && getRecommendFeedbackTarget(item)
      ? [
          {
            key: 'uninterested',
            label: '不喜欢，减少相似内容',
            icon: 'eye-off-outline',
            separated: true,
            onPress: () => onUninterested(item),
          },
        ]
      : [];
  const toggleVote = async () => {
    if (
      !engagementType ||
      session !== getAuthSessionVersion() ||
      currentIdentityRef.current !== identity ||
      pendingVotesRef.current.has(identity)
    )
      return;
    const nextVoted = voted === 1 ? 0 : 1;
    pendingVotesRef.current = new Map(pendingVotesRef.current).set(
      identity,
      nextVoted,
    );
    setPendingVotes(pendingVotesRef.current);
    try {
      const voteType =
        item.type === 'pins'
          ? nextVoted === 1
            ? 'like'
            : 'unlike'
          : nextVoted === 1
            ? 'up'
            : 'neutral';
      const result = await voteContent(item.id, engagementType, voteType);
      if (session !== getAuthSessionVersion()) return;
      const resolvedCount =
        result.voteCount ??
        Math.max(
          0,
          voteCount + Number(result.voted === 1) - Number(voted === 1),
        );
      if (currentIdentityRef.current === identity) {
        setVoted(result.voted);
        setVoteCount(resolvedCount);
      }
      updateContentInteractionCaches(queryClient, {
        type: engagementType,
        id: item.id,
        voted: result.voted,
        voteCount: resolvedCount,
      });
      showToast(getVoteSuccessMessage(engagementType, voted, result.voted));
    } catch (error: unknown) {
      if (session === getAuthSessionVersion())
        showToast(getZhihuErrorMessage(error));
    } finally {
      const remaining = new Map(pendingVotesRef.current);
      remaining.delete(identity);
      pendingVotesRef.current = remaining;
      setPendingVotes(remaining);
    }
  };
  const openComments = () =>
    router.push(
      `/comments/${item.id}?type=${shareType}&count=${item.commentCount}`,
    );
  const menuOptions: MenuOption[] =
    previewVisible && engagementType
      ? [
          {
            key: 'like',
            title:
              voted === 1
                ? isPinType
                  ? '取消点赞'
                  : '取消赞同'
                : isPinType
                  ? '点赞'
                  : '赞同',
            icon: voted === 1 ? 'vote-up-active' : 'vote-up',
            onPress: toggleVote,
            disabled: pendingVotes.has(identity),
          },
          {
            key: 'comment',
            title: '评论',
            icon: 'comment-bubble',
            onPress: openComments,
          },
        ]
      : [];
  const openQuestion = (questionId: string) =>
    router.push({
      pathname: '/question/[id]',
      params: { id: questionId, title: cleanTitle },
    });
  const showPreview = () => {
    void impactAsync(ImpactFeedbackStyle.Medium);
    containerRef.current?.measureInWindow((x, y, width, height) => {
      if (currentIdentityRef.current !== identity) return;
      setOriginLayout({ x, y, width, height });
      setPreviewVisible(true);
    });
  };

  return (
    <RNView ref={containerRef} className="w-full bg-transparent">
      <BouncyButton
        accessibilityState={selected ? { selected: true } : undefined}
        onLongPress={showPreview}
        onPress={
          !textOnly &&
          ((item.type === 'answers' && !answerOpensPreviewList) ||
            isQuestionType ||
            item.type === 'articles')
            ? openDetailWithTitle
            : openDetail
        }
        style={[
          textOnly ? undefined : surface,
          selected && { backgroundColor: selectionColor },
          { opacity: previewVisible ? 0 : 1 },
        ]}
        className="p-4 pb-2 mx-1.5"
      >
        {/* 动态动作提示 (针对关注流) */}
        {textOnly ? (
          <RNView className="flex-row flex-wrap items-center">
            <Text type="caption">
              {typeLabel}
              {!item.hideAuthor && item.actionText
                ? ` · ${item.actionText}`
                : ''}
              {authorLabel ? ' · ' : ''}
            </Text>
            {authorLabel && authorId ? (
              <FeedTextTarget
                accessibilityRole="link"
                accessibilityLabel={`查看${item.author.name}的主页`}
                onPress={openAuthor}
              >
                <Text type="caption">{authorLabel}</Text>
              </FeedTextTarget>
            ) : authorLabel ? (
              <Text type="caption">{authorLabel}</Text>
            ) : null}
          </RNView>
        ) : actor ? (
          <BouncyButton
            accessibilityRole="link"
            accessibilityLabel={`查看${actor.name}的主页`}
            onPress={() => openMember(actor)}
            className="flex-row items-center mb-2"
          >
            <Animated.Image
              fadeDuration={0}
              source={actorAvatarSource}
              className="w-[22px] h-[22px] rounded-full"
            />
            <Text
              className="ml-2 shrink font-semibold"
              style={{ fontSize: 13 }}
              numberOfLines={1}
            >
              {actor.name}
            </Text>
            <Text
              type="secondary"
              className="ml-1.5 shrink"
              style={{ fontSize: 13 }}
              numberOfLines={1}
            >
              {item.actionText?.slice(actor.name.length).trim()}
            </Text>
          </BouncyButton>
        ) : item.actionText && item.hideAuthor && authorId ? (
          <BouncyButton
            accessibilityRole="link"
            accessibilityLabel={`查看${item.author.name}的主页`}
            onPress={openAuthor}
          >
            <Text
              type="secondary"
              className="text-[13px] mb-2 text-tertiary dark:text-tertiary-dark"
            >
              {item.actionText}
            </Text>
          </BouncyButton>
        ) : item.actionText ? (
          <Text
            type="secondary"
            className="text-[13px] mb-2 text-tertiary dark:text-tertiary-dark"
          >
            {item.actionText}
          </Text>
        ) : null}

        {/* 热区1：点击作者头像/姓名 -> 用户页 */}
        {textOnly || item.hideAuthor || namesWriterInExcerpt ? null : (
          <BouncyButton
            disabled={!authorId}
            onPress={openAuthor}
            className="flex-row items-center mb-2"
          >
            <Animated.Image
              fadeDuration={0}
              source={authorAvatarSource}
              className="w-[22px] h-[22px] rounded-full"
            />
            <Text type="secondary" className="ml-2 text-[13px]">
              {item.author.name}
            </Text>
          </BouncyButton>
        )}

        {/* 话题标签 */}
        {item.topics && item.topics.length > 0 && (
          <View className="flex-row flex-wrap mb-2 bg-transparent">
            {item.topics.map((topic) => (
              <BouncyButton
                key={topic.id}
                onPress={() =>
                  router.push({
                    pathname: '/topic/[id]',
                    params: { id: topic.id },
                  })
                }
                className="px-2 py-0.5 rounded-sm mr-2 mb-1"
                style={{ backgroundColor: topicBackground }}
              >
                <Text className="text-[11px] text-tertiary dark:text-tertiary-dark">
                  {topic.name}
                </Text>
              </BouncyButton>
            ))}
          </View>
        )}

        {/* 标题 - 统一为主卡片点击，但点击标题跳转问题 */}
        {textOnly && item.title ? (
          item.type === 'answers' && item.questionId ? (
            <FeedTextTarget
              accessibilityRole="link"
              onLongPress={showPreview}
              onPress={() => openQuestion(String(item.questionId))}
            >
              {sourceTitle}
            </FeedTextTarget>
          ) : (
            sourceTitle
          )
        ) : item.title ? (
          <BouncyButton
            onPress={() => {
              if (item.type === 'answers' && item.questionId) {
                const questionId = String(item.questionId);
                if (Platform.OS === 'android') {
                  transitionTitle(
                    titleRef,
                    questionId,
                    cleanTitle,
                    () => {
                      if (currentIdentityRef.current !== identity) return;
                      openQuestion(questionId);
                    },
                    () => currentIdentityRef.current === identity,
                    titleSource.onSourceHiddenChange,
                    sourceTitle,
                  );
                } else {
                  openQuestion(questionId);
                }
                return;
              }
              if (isQuestionType || item.type === 'articles')
                openDetailWithTitle();
              else openDetail();
            }}
          >
            <RNView
              ref={titleRef}
              collapsable={false}
              style={titleSource.hidden ? { opacity: 0 } : undefined}
            >
              {sourceTitle}
            </RNView>
          </BouncyButton>
        ) : null}

        {/* 摘要与图片 - 统一为主卡片点击，完美穿透 */}
        {textOnly ? (
          <Text type="secondary" numberOfLines={2}>
            {getFeedExcerptText(item, { singleLine: true }) ||
              `查看${typeLabel}`}
          </Text>
        ) : (
          <View className="flex-row mt-1 bg-transparent">
            <View className="flex-1 bg-transparent">
              {isPinType && Array.isArray(item.content) ? (
                <FeedExcerpt
                  contentArray={item.content}
                  prefix={excerptPrefix}
                />
              ) : item.excerpt ? (
                <FeedExcerpt
                  html={item.excerpt}
                  isPlainText={item.excerptIsPlainText}
                  prefix={excerptPrefix}
                />
              ) : null}
            </View>
            {item.image && (
              <FeedThumbnail
                key={`${identity}:${item.image}`}
                uri={item.image}
              />
            )}
          </View>
        )}

        <FeedCardActionRow
          id={item.id}
          voteCount={voteCount}
          voted={voted}
          engagementType={engagementType}
          commentCount={item.commentCount}
          isCollected={storeCollected ?? item.isCollected}
          collectionCount={item.favlistsCount}
          summary={isQuestionType ? getQuestionSummary(item) : undefined}
          textOnly={textOnly}
          voteAction={{
            onPress: toggleVote,
            pending: pendingVotes.has(identity),
            target: pendingVotes.get(identity),
          }}
          onComments={openComments}
          onMore={() => setMenuVisible(true)}
        />

        {menuVisible && (
          <ShareMenu
            visible
            onClose={() => setMenuVisible(false)}
            type={shareType}
            data={shareData}
            additionalOptions={feedbackOptions}
          />
        )}
      </BouncyButton>

      {previewVisible && (
        <FeedPreviewMenu
          onClose={() => setPreviewVisible(false)}
          item={item}
          type={shareType}
          data={shareData}
          feedbackOptions={feedbackOptions}
          options={menuOptions}
          contentIdentity={identity}
          originLayout={originLayout}
        />
      )}
    </RNView>
  );
};

export const FeedCard = React.memo(FeedCardComponent, areFeedCardPropsEqual);
FeedCard.displayName = 'FeedCard';
