import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import React, {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  View as NativeView,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnUI } from 'react-native-worklets';
import { recordReadHistory } from '@/api/zhihu/history';
import type {
  ZhihuPreviewAnswer,
  ZhihuPreviewAnswerMetadata,
  ZhihuPreviewLoginPrompt,
  ZhihuReadingPreviewItem,
} from '@/api/zhihu/nextRender';
import { AnswerEndorsements } from '@/components/AnswerEndorsements';
import { AnswerPreviewFloatingBar } from '@/components/AnswerPreviewFloatingBar';
import { AnswerPreviewPlainBody } from '@/components/AnswerPreviewPlainBody';
import { AnswerPreviewQuestionHeader } from '@/components/AnswerPreviewQuestionHeader';
import {
  AnswerPreviewStage,
  AnswerSlideRow,
  AnswerSlideSurface,
  useAnswerPreviewMotion,
  useAnswerSlide,
} from '@/components/answerPreviewMotion';
import { CollapsedContentRow } from '@/components/CollapsedContentRow';
import { useContentCardSurface } from '@/components/contentCardSurface';
import {
  DetailNavigationHeader,
  useDetailNavigationHeight,
} from '@/components/DetailNavigationHeader';
import { FeedCardActionRow } from '@/components/FeedCardActionRow';
import { ListFooter } from '@/components/ListFooter';
import { ListRefreshControl } from '@/components/ListRefreshControl';
import { PageLoadingRing } from '@/components/PageLoadingRing';
import { PaidPreviewNotice } from '@/components/PaidPreviewNotice';
import { QueryErrorView } from '@/components/QueryErrorView';
import { QuestionDetailListContext } from '@/components/questionDetailFold';
import { ShareMenu } from '@/components/ShareMenu';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, useRuntimeThemeColors, View } from '@/components/Themed';
import {
  readingTitleSide,
  readingTitleStyle,
  readingTitleTop,
} from '@/constants/readingTitle';
import { usePaneDimensions } from '@/features/adaptive-layout/PaneContext';
import { TitleTransitionTarget } from '@/features/adaptive-layout/TitleTransition';
import { usePaneRouter as useRouter } from '@/features/adaptive-layout/usePaneRouter';
import {
  CollapseMotionContext,
  CollapseSlideView,
  ZhihuStructuredContent,
} from '@/features/rich-content';
import { useAnswerPreviewAutoLoad } from '@/hooks/useAnswerPreviewAutoLoad';
import { useAnswerPreviewBody } from '@/hooks/useAnswerPreviewBody';
import { useAnswerPreviewCollapse } from '@/hooks/useAnswerPreviewCollapse';
import { useAnswerPreviewFloatingBar } from '@/hooks/useAnswerPreviewFloatingBar';
import { useAnswerPreviewQuery } from '@/hooks/useAnswerPreviewQuery';
import { useAnswerReadTouch } from '@/hooks/useAnswerReadTouch';
import { useContentListFilter } from '@/hooks/useContentListFilter';
import { useDetailHeaderState } from '@/hooks/useDetailHeaderState';
import { useListPreload } from '@/hooks/useListPreload';
import { useReadingInset } from '@/hooks/useReadingInset';
import { useResolvedCollectionStatus } from '@/hooks/useResolvedCollectionStatus';
import { getAuthSessionVersion } from '@/store/useAuthStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import type { ZhihuStructuredContent as StructuredContent } from '@/types/zhihu';
import {
  findInsertedPreviewAnswerIds,
  formatAnswerPublishInfo,
  shouldShowPreviewQuestion,
} from '@/utils/answerPreviewDisplay';
import {
  type AnswerReadingContext,
  getAnswerReadingRouteParams,
} from '@/utils/answerReadingContext';
import { getPreviewFilterSignals } from '@/utils/contentFilterSignals';
import { type FilteredListItem, isCollapsedGroup } from '@/utils/feedFilter';
import { refreshInfiniteQuery } from '@/utils/query';
import { scrollListToTop } from '@/utils/scrollListToTop';
import { getZhihuErrorMessage } from '@/utils/zhihuError';
import { BouncyButton } from './BouncyButton';

type PreviewItem = ZhihuReadingPreviewItem;
type PreviewListItem = FilteredListItem<PreviewItem>;
const EMPTY_PREVIEW_ITEMS: PreviewItem[] = [];

function previewItemKey(item: PreviewItem): string {
  return `${item.type}:${item.id}`;
}
type PreviewAnswer = Exclude<PreviewItem, ZhihuPreviewLoginPrompt>;
const initialContentIds = new WeakMap<StructuredContent, number>();
let initialContentSequence = 0;
const DEFAULT_ANSWER_CONTEXT: AnswerReadingContext = { scene: 'unknown' };
/** Space between answer cards; also kept above a card scrolled under the header. */
const CARD_GAP = 8;
const LIST_PADDING = 6;
const LIST_TOP = 4;
const CARD_PADDING = 12;

/** Cache identity is local; neither prose nor opaque continuation URLs become keys. */
function initialContentId(content: StructuredContent): number {
  const existing = initialContentIds.get(content);
  if (existing !== undefined) return existing;
  const identity = ++initialContentSequence;
  initialContentIds.set(content, identity);
  return identity;
}

interface AnswerPreviewCardProps {
  item: PreviewAnswer;
  scope: string;
  sessionVersion: number;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onMore: () => void;
  onRefresh: () => void;
  onSelectionActionsChange: (visible: boolean) => void;
  showQuestion: boolean;
  onQuestionTitleLayout?: (bottom: number) => void;
  onFooterRef: (
    id: string,
    view: Pick<ViewInstance, 'measureInWindow'> | null,
  ) => void;
  onFooterLayout: () => void;
  onBodyLoader: (id: string, loader: (() => Promise<unknown>) | null) => void;
  onClippedHeight: (id: string, height: number) => void;
  onBodyMeasure: (id: string, measure: (() => number | null) | null) => void;
}

function AnswerPreviewStructuredBody({
  item,
  scope,
  sessionVersion,
  expanded,
  onExpandedChange,
  onRefresh,
  onSelectionActionsChange,
  onBodyLoader,
  footerContent,
  onClippedHeightChange,
}: Pick<
  AnswerPreviewCardProps,
  | 'scope'
  | 'sessionVersion'
  | 'expanded'
  | 'onExpandedChange'
  | 'onRefresh'
  | 'onSelectionActionsChange'
  | 'onBodyLoader'
> & {
  item: ZhihuPreviewAnswer;
  footerContent?: ReactNode;
  onClippedHeightChange: (height: number) => void;
}) {
  const initialContent = item.structuredContent;
  const sourceId = initialContentId(initialContent);
  const body = useAnswerPreviewBody({
    scope,
    answerId: item.id,
    sessionVersion,
    sourceId,
    initialContent,
    onRefresh,
  });
  const bodyLoader =
    expanded && !body.isLoadingMore ? body.autoLoadMore : undefined;
  useEffect(() => {
    onBodyLoader(item.id, bodyLoader ?? null);
    return () => onBodyLoader(item.id, null);
  }, [item.id, bodyLoader, onBodyLoader]);
  return (
    <ZhihuStructuredContent
      content={body.content}
      documentId={`answer-preview:${sessionVersion}:${item.id}:${sourceId}`}
      objectId={item.id}
      renderer="shared"
      onRefresh={() => void body.refresh()}
      onSelectionActionsChange={onSelectionActionsChange}
      collapseMode="height"
      footerContent={footerContent}
      onClippedHeightChange={onClippedHeightChange}
      expanded={expanded}
      onExpandedChange={(nextExpanded) => {
        onExpandedChange(nextExpanded);
        body.onExpandedChange(nextExpanded);
      }}
      hasMore={body.hasMore}
      isLoadingMore={body.isLoadingMore}
      loadMoreError={body.loadMoreError}
      onLoadMore={body.loadMore}
      showLoadMoreControl={false}
      expandLabel="展开回答"
      collapseLabel="收起回答"
      showFallbackNotice={false}
    />
  );
}

const AnswerPreviewCard = React.memo(function AnswerPreviewCard({
  item,
  scope,
  sessionVersion,
  expanded,
  onExpandedChange,
  onMore,
  onRefresh,
  onSelectionActionsChange,
  showQuestion,
  onQuestionTitleLayout,
  onFooterRef,
  onFooterLayout,
  onBodyLoader,
  onClippedHeight,
  onBodyMeasure,
}: AnswerPreviewCardProps) {
  const router = useRouter();
  const surface = useContentCardSurface({ radius: 16, gap: CARD_GAP });
  const { width } = usePaneDimensions();
  const readingInset = useReadingInset();
  const footerRef = useCallback(
    (view: ViewInstance | null) => onFooterRef(item.id, view),
    [item.id, onFooterRef],
  );
  const handleClippedHeight = useCallback(
    (height: number) => onClippedHeight(item.id, height),
    [item.id, onClippedHeight],
  );
  const slide = useAnswerSlide(item.id);
  const cardRef = useRef<ViewInstance | null>(null);
  const viewportRef = useRef<ViewInstance | null>(null);
  const collapseMotion = useMemo(
    () => ({
      slide,
      viewportRef: (view: ViewInstance | null) => {
        viewportRef.current = view;
      },
    }),
    [slide],
  );
  useEffect(() => {
    /** Where the visible text ends, from the top of the card. */
    const measure = () => {
      let top: number | null = null;
      let bottom: number | null = null;
      cardRef.current?.measureInWindow((_x, y) => {
        top = y;
      });
      viewportRef.current?.measureInWindow((_x, y, _width, height) => {
        bottom = y + height;
      });
      return top === null || bottom === null ? null : bottom - top;
    };
    onBodyMeasure(item.id, measure);
    return () => onBodyMeasure(item.id, null);
  }, [item.id, onBodyMeasure]);
  const footerContent = item.publishInfo ? (
    <View className="bg-transparent">
      {formatAnswerPublishInfo(item.publishInfo).map((line) => (
        <Text key={line} type="secondary" className="text-xs leading-5">
          {line}
        </Text>
      ))}
    </View>
  ) : undefined;

  return (
    <NativeView
      ref={cardRef}
      collapsable={false}
      style={[
        { padding: CARD_PADDING },
        onQuestionTitleLayout && { paddingTop: readingTitleTop - LIST_TOP },
        surface,
        slide && {
          backgroundColor: 'transparent',
          borderBottomColor: 'transparent',
        },
      ]}
    >
      {slide ? <AnswerSlideSurface slide={slide} surface={surface} /> : null}
      {showQuestion ? (
        <TitleTransitionTarget
          id={String(item.question.id)}
          enabled={!!onQuestionTitleLayout}
        >
          <BouncyButton
            accessibilityRole="link"
            disabled={!item.question.id}
            style={{ borderRadius: 12 }}
            onPress={() =>
              router.push({
                pathname: '/question/[id]',
                params: { id: item.question.id },
              })
            }
          >
            <Text
              className="mb-3"
              style={[
                readingTitleStyle,
                {
                  marginHorizontal:
                    readingInset +
                    readingTitleSide -
                    LIST_PADDING -
                    CARD_PADDING,
                },
              ]}
              onLayout={({ nativeEvent: { layout } }) =>
                onQuestionTitleLayout?.(
                  readingTitleTop - LIST_TOP + layout.y + layout.height,
                )
              }
            >
              {item.question.title}
            </Text>
          </BouncyButton>
        </TitleTransitionTarget>
      ) : null}
      <BouncyButton
        className="flex-row items-center mb-3"
        style={{ borderRadius: 12 }}
        onPress={() => {
          const memberId = item.author.url_token || item.author.id;
          if (memberId)
            router.push({
              pathname: '/user/[id]',
              params: {
                id: memberId,
                avatar: item.author.avatar_url,
                name: item.author.name,
                ...(item.author.headline
                  ? { headline: item.author.headline }
                  : {}),
              },
            });
        }}
      >
        <StableAvatar
          uri={item.author.avatar_url}
          style={{ width: 32, height: 32, borderRadius: 16 }}
        />
        <View className="ml-2 flex-1 bg-transparent">
          <Text className="font-semibold">{item.author.name}</Text>
          {item.author.headline ? (
            <Text type="secondary" numberOfLines={1} className="text-xs">
              {item.author.headline}
            </Text>
          ) : null}
        </View>
      </BouncyButton>
      <AnswerEndorsements endorsements={item.endorsements} />
      <PaidPreviewNotice item={item} />
      <CollapseMotionContext.Provider value={collapseMotion}>
        {'structuredContent' in item ? (
          <AnswerPreviewStructuredBody
            item={item}
            scope={scope}
            sessionVersion={sessionVersion}
            expanded={expanded}
            onExpandedChange={onExpandedChange}
            onRefresh={onRefresh}
            onSelectionActionsChange={onSelectionActionsChange}
            onBodyLoader={onBodyLoader}
            footerContent={footerContent}
            onClippedHeightChange={handleClippedHeight}
          />
        ) : (
          <AnswerPreviewPlainBody
            item={item}
            scope={scope}
            expanded={expanded}
            onExpandedChange={onExpandedChange}
            onRefresh={onRefresh}
            onSelectionActionsChange={onSelectionActionsChange}
            footerContent={footerContent}
            contentWidth={width - (LIST_PADDING + CARD_PADDING) * 2}
            onClippedHeightChange={handleClippedHeight}
          />
        )}
      </CollapseMotionContext.Provider>
      <NativeView
        ref={footerRef}
        collapsable={false}
        onLayout={onFooterLayout}
        className="mt-2 bg-transparent"
      >
        <CollapseSlideView slide={slide}>
          <FeedCardActionRow
            id={item.id}
            voteCount={item.voteup_count}
            voted={item.relationship.voting}
            engagementType="answers"
            commentCount={item.comment_count}
            isCollected={item.relationship.is_favorited}
            collectionCount={item.favlists_count}
            showDownvote
            commentAccessibilityLabel="查看评论"
            onComments={() =>
              router.push(
                `/comments/${item.id}?type=answer&count=${item.comment_count}`,
              )
            }
            onMore={onMore}
          />
        </CollapseSlideView>
      </NativeView>
    </NativeView>
  );
});

export interface AnswerPreviewListProps {
  answerId: string;
  questionId?: string;
  title?: string;
  sortBy?: string;
  answerContext?: AnswerReadingContext;
}

/** Entered after a normal answer card; list and each body page independently. */
export function AnswerPreviewList({
  answerId,
  questionId,
  title,
  sortBy,
  answerContext = DEFAULT_ANSWER_CONTEXT,
}: AnswerPreviewListProps) {
  const router = useRouter();
  const listPreload = useListPreload(0.5);
  const colors = useRuntimeThemeColors();
  const insets = useSafeAreaInsets();
  const navigationHeight = useDetailNavigationHeight();
  const queryClient = useQueryClient();
  const query = useAnswerPreviewQuery({
    answerId,
    questionId,
    scene: answerContext.scene,
  });
  useResolvedCollectionStatus(
    answerId,
    'answer',
    query.selectedAnswer !== undefined &&
      query.selectedAnswer.relationship.is_favorited === undefined,
  );
  const listRef = useRef<FlashListRef<PreviewListItem>>(null);
  const scope = JSON.stringify([
    query.sessionVersion,
    answerId,
    answerContext.scene,
    answerContext.scene === 'question_feed' ? questionId : null,
    answerContext.scene === 'profile_answer' ? answerContext.memberId : null,
    answerContext.scene === 'profile_answer' ? answerContext.memberSort : null,
  ]);
  const selectedSettledScope = useRef<string | null>(null);
  useEffect(() => {
    if (!query.selectedIsPending) selectedSettledScope.current = scope;
  }, [scope, query.selectedIsPending]);
  const [headerHeight, setHeaderHeight] = useState(0);
  const waitingForFirstAnswer =
    query.selectedIsPending && selectedSettledScope.current !== scope;
  const [refreshingScope, setRefreshingScope] = useState<string | null>(null);
  const enableBrowseHistory = useSettingsStore(
    (state) => state.enableBrowseHistory,
  );
  const recordedHistory = useRef({ scope, ids: new Set<string>() });
  const recordAnswer = useCallback(
    (id: string) => {
      if (
        !enableBrowseHistory ||
        getAuthSessionVersion() !== query.sessionVersion
      )
        return;
      if (recordedHistory.current.scope !== scope)
        recordedHistory.current = { scope, ids: new Set() };
      if (recordedHistory.current.ids.has(id)) return;
      recordedHistory.current.ids.add(id);
      recordReadHistory({ content_token: id, content_type: 'answer' });
    },
    [enableBrowseHistory, scope, query.sessionVersion],
  );
  useEffect(() => recordAnswer(answerId), [recordAnswer, answerId]);
  const [expandedState, setExpandedState] = useState({
    scope,
    ids: new Set([answerId]),
  });
  useEffect(() => {
    setExpandedState((current) =>
      current.scope === scope ? current : { scope, ids: new Set([answerId]) },
    );
  }, [answerId, scope]);
  const expandedIds = useMemo(
    () =>
      expandedState.scope === scope ? expandedState.ids : new Set([answerId]),
    [answerId, expandedState, scope],
  );
  const {
    filterInsertedAnswers,
    filterItems,
    collapsedRowProps,
    resetCollapsed,
  } = useContentListFilter('preview', scope);
  const insertedIds = useMemo(
    () =>
      filterInsertedAnswers
        ? findInsertedPreviewAnswerIds(query.items, answerId, expandedIds)
        : undefined,
    [answerId, expandedIds, filterInsertedAnswers, query.items],
  );
  const displayedItems = useMemo(
    () =>
      waitingForFirstAnswer
        ? EMPTY_PREVIEW_ITEMS
        : filterItems(
            query.items,
            (item) =>
              item.type === 'answer' && item.id !== answerId
                ? getPreviewFilterSignals(item, insertedIds?.has(item.id))
                : undefined,
            previewItemKey,
          ),
    [answerId, filterItems, insertedIds, query.items, waitingForFirstAnswer],
  );
  const displayedAnswers = useMemo(
    () =>
      displayedItems.filter(
        (item): item is PreviewItem => !isCollapsedGroup(item),
      ),
    [displayedItems],
  );
  const visibleScope = useMemo(() => ({ scope }), [scope]);
  const currentVisibleScope = useRef(visibleScope);
  currentVisibleScope.current = visibleScope;
  const [visibleAnswers, setVisibleAnswers] = useState({
    scope: visibleScope,
    ids: new Set<string>(),
  });
  const readAnswerIds = useMemo(
    () =>
      visibleAnswers.scope === visibleScope
        ? displayedAnswers.flatMap((item) =>
            item.type === 'answer' &&
            visibleAnswers.ids.has(item.id) &&
            expandedIds.has(item.id)
              ? [item.id]
              : [],
          )
        : [],
    [displayedAnswers, expandedIds, visibleAnswers, visibleScope],
  );
  useAnswerReadTouch(
    readAnswerIds,
    !waitingForFirstAnswer && getAuthSessionVersion() === query.sessionVersion,
  );
  const floatingBar = useAnswerPreviewFloatingBar({
    scope,
    items: displayedAnswers,
    expandedIds,
    navigationHeight: insets.top + navigationHeight,
  });
  const autoLoad = useAnswerPreviewAutoLoad({
    scope,
    expandedIds,
    navigationHeight: insets.top + navigationHeight,
  });
  const handleViewableItemsChanged = useCallback(
    (info: {
      viewableItems: { item: PreviewListItem; isViewable?: boolean }[];
    }) => {
      if (currentVisibleScope.current !== visibleScope) return;
      const viewableItems = info.viewableItems.flatMap(
        ({ item, isViewable }) =>
          isCollapsedGroup(item) ? [] : [{ item, isViewable }],
      );
      const ids = new Set(
        viewableItems.flatMap(({ item, isViewable }) =>
          item.type === 'answer' && isViewable !== false ? [item.id] : [],
        ),
      );
      setVisibleAnswers((current) =>
        current.scope === visibleScope &&
        current.ids.size === ids.size &&
        [...ids].every((id) => current.ids.has(id))
          ? current
          : { scope: visibleScope, ids },
      );
      floatingBar.onViewableItemsChanged({ viewableItems });
      autoLoad.onViewableItemsChanged({ viewableItems });
    },
    [
      visibleScope,
      floatingBar.onViewableItemsChanged,
      autoLoad.onViewableItemsChanged,
    ],
  );
  const handleFooterRef = useCallback(
    (id: string, view: Pick<ViewInstance, 'measureInWindow'> | null) => {
      floatingBar.registerFooter(id, view);
      autoLoad.registerFooter(id, view);
    },
    [floatingBar.registerFooter, autoLoad.registerFooter],
  );
  const handleFooterLayout = useCallback(() => {
    floatingBar.onFooterLayout();
    autoLoad.onFooterLayout();
  }, [floatingBar.onFooterLayout, autoLoad.onFooterLayout]);
  const readingInset = useReadingInset();
  const headerState = useDetailHeaderState(scope);
  const { onScrollOffset } = headerState;
  const updateTitle = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } =
        event.nativeEvent;
      scheduleOnUI(
        onScrollOffset,
        contentOffset.y,
        contentSize.height - layoutMeasurement.height,
      );
    },
    [onScrollOffset],
  );
  const answerMotion = useAnswerPreviewMotion();
  const collapseAnswer = useAnswerPreviewCollapse({
    listRef,
    shiftBy: answerMotion.shiftBy,
    nudgeBy: answerMotion.nudgeBy,
    getViewport: answerMotion.getViewport,
    motion: answerMotion.motion,
    scope,
    // Leave the card gap visible below the header, as between cards.
    viewOffset: insets.top + navigationHeight + CARD_GAP,
    bottomOffset: insets.bottom,
  });
  answerMotion.listShift.current = collapseAnswer.onListShift;
  const { motion, shiftBy, getViewport } = answerMotion;
  const { cancel: cancelCollapse } = collapseAnswer;
  const detailList = useMemo(
    () => ({
      motion,
      // 问题描述接手以后，不再替某条回答守位置。
      shiftBy: (...move: Parameters<typeof shiftBy>) => {
        cancelCollapse();
        return shiftBy(...move);
      },
      getViewport,
      scrollTo: (offset: number) =>
        listRef.current?.scrollToOffset({ offset, animated: false }),
      viewTop: insets.top + navigationHeight,
    }),
    [
      motion,
      shiftBy,
      getViewport,
      cancelCollapse,
      insets.top,
      navigationHeight,
    ],
  );
  const clippedHeights = useRef(new Map<string, number>());
  const handleClippedHeight = useCallback((id: string, height: number) => {
    clippedHeights.current.set(id, height);
  }, []);
  const bodyMeasures = useRef(new Map<string, () => number | null>());
  const handleBodyMeasure = useCallback(
    (id: string, measure: (() => number | null) | null) => {
      if (measure) bodyMeasures.current.set(id, measure);
      else bodyMeasures.current.delete(id);
    },
    [],
  );
  const isSliding = useRef(false);
  isSliding.current = answerMotion.stage.slide !== null;
  const measureBody = useCallback((id: string, expanded: boolean) => {
    const clippedHeight = clippedHeights.current.get(id);
    // Halfway through a slide the measured edge is not where it will end up.
    const bottom = isSliding.current ? null : bodyMeasures.current.get(id)?.();
    if (!clippedHeight || bottom == null) return undefined;
    return {
      clippedHeight,
      keptBottom: expanded ? bottom - clippedHeight : bottom,
    };
  }, []);
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      // The title changes together with the list, not before it.
      if (!answerMotion.announcing.current) updateTitle(event);
      floatingBar.onScroll(event);
      autoLoad.onScroll(event);
      collapseAnswer.onScroll(event.nativeEvent.contentOffset.y);
    },
    [
      updateTitle,
      floatingBar.onScroll,
      autoLoad.onScroll,
      collapseAnswer.onScroll,
      answerMotion.announcing,
    ],
  );
  const handleScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      updateTitle(event);
      floatingBar.onScrollEnd(event);
      autoLoad.onScrollEnd(event);
    },
    [updateTitle, floatingBar.onScrollEnd, autoLoad.onScrollEnd],
  );
  const handleTitleLayout = useCallback(
    (bottom: number) => {
      // Title coordinates are local to the list header, following its 4px inset.
      headerState.onHeaderLayout(Math.max(1, LIST_TOP + bottom));
    },
    [headerState.onHeaderLayout],
  );
  const [questionMenu, setQuestionMenu] = useState<string | null>(null);
  const [menuState, setMenuState] = useState<{
    scope: string;
    item: ZhihuPreviewAnswerMetadata;
  } | null>(null);
  const activeMenu = menuState?.scope === scope ? menuState.item : null;
  const openDetail = useCallback(
    (id: string, itemQuestionId?: string, itemTitle?: string) => {
      router.push({
        pathname: '/answer/[id]',
        params: {
          id,
          readingMode: 'detail',
          ...getAnswerReadingRouteParams(answerContext),
          ...(itemQuestionId ? { questionId: itemQuestionId } : {}),
          ...(itemTitle ? { title: itemTitle } : {}),
          ...(sortBy ? { sortBy } : {}),
        },
      });
    },
    [router, sortBy, answerContext],
  );
  /** The answer whose selected text has its actions up, in the bar's place. */
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const changeSelecting = (id: string, visible: boolean) =>
    setSelectingId((current) =>
      visible ? id : current === id ? null : current,
    );
  const refreshBody = useCallback(
    (id: string) => {
      if (id === answerId) void query.refetchSelected();
      else
        void queryClient.invalidateQueries({
          queryKey: query.queryKey,
          exact: true,
        });
    },
    [queryClient, answerId, query.refetchSelected, query.queryKey],
  );
  const refreshPreview = useCallback(
    () =>
      Promise.all([
        refreshInfiniteQuery(queryClient, query.queryKey),
        query.refetchSelected(),
      ]),
    [queryClient, query.queryKey, query.refetchSelected],
  );
  const changeExpanded = useCallback(
    (id: string, expanded: boolean) => {
      if (currentVisibleScope.current !== visibleScope) return;
      if (expanded) recordAnswer(id);
      const applyExpanded = () => {
        if (currentVisibleScope.current !== visibleScope) return;
        setExpandedState((current) => {
          const ids = new Set(
            current.scope === scope ? current.ids : [answerId],
          );
          if (expanded) ids.add(id);
          else ids.delete(id);
          return { scope, ids };
        });
      };
      if (expanded) {
        floatingBar.onOpened(id);
        collapseAnswer.expand(id, applyExpanded, measureBody(id, false));
      } else {
        collapseAnswer.collapse(id, applyExpanded, measureBody(id, true));
      }
    },
    [
      recordAnswer,
      scope,
      visibleScope,
      answerId,
      collapseAnswer.expand,
      collapseAnswer.collapse,
      floatingBar.onOpened,
      measureBody,
    ],
  );
  const selectedQuestion =
    query.items.find(
      (item): item is PreviewAnswer =>
        item.type === 'answer' && item.id === answerId,
    )?.question ??
    query.items.find((item): item is PreviewAnswer => item.type === 'answer')
      ?.question;
  const contextQuestionId =
    answerContext.scene === 'question_feed'
      ? questionId || query.feedQuestionId || selectedQuestion?.id
      : query.feedQuestionId;
  // The question card shows its own ring until its details arrive.
  const questionLoading =
    useIsFetching({
      queryKey: ['question', contextQuestionId],
      predicate: ({ state }) => state.status === 'pending',
    }) > 0;
  const screenTitle = contextQuestionId
    ? ((questionId === contextQuestionId ||
        answerContext.scene === 'question_feed') &&
        title) ||
      (selectedQuestion?.id === contextQuestionId && selectedQuestion.title) ||
      '回答预览'
    : floatingBar.activeAnswer?.question.title ||
      selectedQuestion?.title ||
      title ||
      '回答预览';

  const allAnswersFailed =
    query.selectedIsError && query.isError && query.items.length === 0;
  let answerStatus: ReactNode = null;
  if (query.selectedIsPending) {
    // Nothing is on screen for the first answer, so the page shows its own ring.
    answerStatus = waitingForFirstAnswer ? null : (
      <ActivityIndicator style={{ paddingVertical: 20 }} color={colors.link} />
    );
  } else if (allAnswersFailed) {
    answerStatus = (
      <>
        <QueryErrorView
          message={getZhihuErrorMessage(query.selectedError)}
          onRetry={() => void refreshPreview()}
        />
        <BouncyButton
          onPress={() => openDetail(answerId, questionId, title)}
          className="items-center py-3"
        >
          <Text style={{ color: colors.link }}>进入所选回答详情</Text>
        </BouncyButton>
      </>
    );
  } else if (query.selectedIsError) {
    answerStatus = (
      <QueryErrorView
        compact
        message={`所选回答加载失败：${getZhihuErrorMessage(query.selectedError)}`}
        onRetry={() => void query.refetchSelected()}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <DetailNavigationHeader
        screenTitle="回答预览"
        title={screenTitle}
        floatingActions
        onMore={
          contextQuestionId
            ? () => setQuestionMenu(contextQuestionId)
            : floatingBar.activeAnswer
              ? () => {
                  if (floatingBar.activeAnswer)
                    setMenuState({ scope, item: floatingBar.activeAnswer });
                }
              : undefined
        }
        collapsed={headerState.collapsed}
        progress={headerState.headerProgress}
        onBack={() => router.back()}
        onTitlePress={() => {
          collapseAnswer.release();
          scrollListToTop(listRef.current);
        }}
      />
      <QuestionDetailListContext.Provider value={detailList}>
        <AnswerPreviewStage stage={answerMotion.stage}>
          <FlashList<PreviewListItem>
            key={scope}
            ref={listRef}
            // Cards change height as answers and images measure, and every
            // correction redraws the indicator; the home feed hides it too.
            showsVerticalScrollIndicator={false}
            data={displayedItems}
            extraData={collapsedRowProps}
            onViewableItemsChanged={handleViewableItemsChanged}
            viewabilityConfig={floatingBar.viewabilityConfig}
            onScroll={handleScroll}
            renderScrollComponent={answerMotion.renderScrollComponent}
            onScrollBeginDrag={collapseAnswer.release}
            onScrollEndDrag={handleScrollEnd}
            onMomentumScrollBegin={() => collapseAnswer.onMomentum(true)}
            onMomentumScrollEnd={(event) => {
              collapseAnswer.onMomentum(false);
              handleScrollEnd(event);
            }}
            onCommitLayoutEffect={collapseAnswer.onCommitLayout}
            scrollEventThrottle={16}
            keyExtractor={(item) =>
              isCollapsedGroup(item) ? item.groupKey : previewItemKey(item)
            }
            getItemType={(item) =>
              isCollapsedGroup(item) ? 'collapsed' : item.type
            }
            contentContainerStyle={{
              paddingHorizontal: LIST_PADDING,
              paddingTop: insets.top + navigationHeight + LIST_TOP,
              // The floating bar never shows here: the last answer's own actions
              // are in view by the time the list ends.
              paddingBottom: insets.bottom + answerMotion.extraBottom,
            }}
            renderItem={({ item, index }) => (
              <AnswerSlideRow index={index}>
                {isCollapsedGroup(item) ? (
                  <CollapsedContentRow group={item} {...collapsedRowProps} />
                ) : item.type === 'login_prompt' ? (
                  <View
                    className="items-center p-3 rounded-2xl mb-2"
                    style={{ backgroundColor: colors.backgroundSecondary }}
                  >
                    <Text type="secondary" className="mb-3 text-center">
                      {item.description || '登录后继续阅读更多回答'}
                    </Text>
                    <BouncyButton onPress={() => router.push('/login')}>
                      <Text style={{ color: colors.link }}>去登录</Text>
                    </BouncyButton>
                  </View>
                ) : (
                  <AnswerPreviewCard
                    item={item}
                    scope={scope}
                    sessionVersion={query.sessionVersion}
                    expanded={expandedIds.has(item.id)}
                    onExpandedChange={(expanded) =>
                      changeExpanded(item.id, expanded)
                    }
                    onMore={() => setMenuState({ scope, item })}
                    onRefresh={() => refreshBody(item.id)}
                    onSelectionActionsChange={(visible) =>
                      changeSelecting(item.id, visible)
                    }
                    showQuestion={shouldShowPreviewQuestion(
                      displayedItems,
                      index,
                      contextQuestionId,
                    )}
                    onQuestionTitleLayout={
                      !contextQuestionId && index === 0
                        ? handleTitleLayout
                        : undefined
                    }
                    onFooterRef={handleFooterRef}
                    onFooterLayout={handleFooterLayout}
                    onBodyLoader={autoLoad.registerLoader}
                    onClippedHeight={handleClippedHeight}
                    onBodyMeasure={handleBodyMeasure}
                  />
                )}
              </AnswerSlideRow>
            )}
            onEndReached={() => {
              if (
                !waitingForFirstAnswer &&
                query.hasNextPage &&
                !query.isFetching &&
                !query.isError
              )
                void query.fetchNextPage({ cancelRefetch: false });
            }}
            {...listPreload}
            refreshControl={
              <ListRefreshControl
                loading={questionLoading || query.selectedIsPending}
                refreshing={refreshingScope === scope}
                onRefresh={() => {
                  collapseAnswer.cancel();
                  resetCollapsed();
                  setExpandedState({ scope, ids: new Set([answerId]) });
                  setRefreshingScope(scope);
                  const finishRefresh = () =>
                    setRefreshingScope((current) =>
                      current === scope ? null : current,
                    );
                  void refreshPreview().then(finishRefresh, finishRefresh);
                }}
                indicatorTop={insets.top + navigationHeight + LIST_TOP}
                gapAbove={LIST_TOP}
              />
            }
            ListHeaderComponent={
              contextQuestionId || answerStatus ? (
                <>
                  {contextQuestionId ? (
                    <View
                      className="bg-transparent"
                      onLayout={({ nativeEvent }) =>
                        setHeaderHeight(nativeEvent.layout.height)
                      }
                    >
                      <AnswerPreviewQuestionHeader
                        key={contextQuestionId}
                        id={contextQuestionId}
                        title={screenTitle}
                        readingInset={readingInset}
                        listInset={LIST_PADDING}
                        topInset={LIST_TOP}
                        onTitleLayout={handleTitleLayout}
                      />
                    </View>
                  ) : null}
                  {answerStatus}
                </>
              ) : null
            }
            ListEmptyComponent={
              !query.selectedIsError && !query.selectedIsPending ? (
                <AnswerSlideRow index={0}>
                  <Text type="secondary" className="text-center py-10">
                    暂无可预览的回答
                  </Text>
                </AnswerSlideRow>
              ) : null
            }
            ListFooterComponent={
              <AnswerSlideRow index={Number.POSITIVE_INFINITY}>
                {waitingForFirstAnswer ||
                allAnswersFailed ? null : query.paginationError &&
                  !query.isPending &&
                  !query.isFetchingNextPage &&
                  !query.isError ? (
                  <Text type="secondary" className="text-center py-5">
                    {query.paginationError}
                  </Text>
                ) : (
                  <ListFooter
                    cardGap={CARD_GAP}
                    count={query.items.length}
                    // One answer is usually taller than the screen.
                    endTextFrom={1}
                    loading={query.isPending || query.isFetchingNextPage}
                    hasMore={Boolean(query.hasNextPage)}
                    failed={query.isError}
                    failedText="后续回答加载失败"
                    error={query.error}
                    onRetry={() =>
                      void (query.isFetchNextPageError
                        ? query.fetchNextPage()
                        : query.refetch())
                    }
                    inset={false}
                  />
                )}
              </AnswerSlideRow>
            }
          />
        </AnswerPreviewStage>
      </QuestionDetailListContext.Provider>
      {waitingForFirstAnswer ? (
        <PageLoadingRing
          clearOf={insets.top + navigationHeight + headerHeight}
        />
      ) : null}
      <AnswerPreviewFloatingBar
        answer={floatingBar.activeAnswer}
        visible={floatingBar.visible && selectingId === null}
        bottomInset={insets.bottom}
        canCollapse={
          floatingBar.activeAnswer !== null &&
          expandedIds.has(floatingBar.activeAnswer.id)
        }
        onCollapse={(id) => changeExpanded(id, false)}
        onMore={(item) => setMenuState({ scope, item })}
      />
      <ShareMenu
        visible={Boolean(
          activeMenu ||
            (contextQuestionId && questionMenu === contextQuestionId),
        )}
        onClose={() => {
          setMenuState(null);
          setQuestionMenu(null);
        }}
        type={activeMenu ? 'answer' : 'question'}
        data={
          activeMenu
            ? {
                id: activeMenu.id,
                title: activeMenu.question.title,
                questionId: activeMenu.question.id,
                author: activeMenu.author.name,
                authorHeadline: activeMenu.author.headline,
                excerpt: activeMenu.excerpt,
                isCollected: activeMenu.relationship.is_favorited,
              }
            : contextQuestionId
              ? { id: contextQuestionId, title: screenTitle }
              : null
        }
      />
    </View>
  );
}
