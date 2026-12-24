import { useLocalSearchParams, useNavigation } from 'expo-router';
import type { NativeStackNavigationProp } from 'expo-router/native-stack';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type LayoutChangeEvent, Platform } from 'react-native';
import PagerView, { type PagerViewRef } from 'react-native-pager-view';
import { recordReadHistory } from '@/api/zhihu/history';
import {
  AnswerDetailView,
  type AnswerEndorsementSource,
} from '@/components/AnswerDetailView';
import { AnswerPreviewList } from '@/components/AnswerPreviewList';
import { DetailNavigationHeader } from '@/components/DetailNavigationHeader';
import { ShareMenu } from '@/components/ShareMenu';
import { View } from '@/components/Themed';
import {
  useIsTwoPaneLayout,
  usePaneEntering,
} from '@/features/adaptive-layout/PaneContext';
import { useSwipeBackMode } from '@/features/adaptive-layout/swipeBackMode';
import {
  beginRenderPass,
  endRenderPass,
} from '@/features/diagnostics/renderTiming';
import { trace, traceOpenMark } from '@/features/diagnostics/tapTrace';
import { ANSWER_PRELOAD_RADIUS } from '@/features/rich-content';
import { useAnswerDetailQuery } from '@/hooks/useAnswerDetailQuery';
import { useAnswerReadSession } from '@/hooks/useAnswerDetailRead';
import { useAnswerHeaderState } from '@/hooks/useAnswerHeaderState';
import { useAnswerPagerSource } from '@/hooks/useAnswerPagerSource';
import { useAnswerPageVisit } from '@/hooks/useAnswerPageVisit';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useNeighborAnswerPrefetch } from '@/hooks/useNeighborAnswerPrefetch';
import { usePinnedAnswerTitle } from '@/hooks/usePinnedAnswerTitle';
import { useSettingsStore } from '@/store/useSettingsStore';
import { getAnswerReadingContext } from '@/utils/answerReadingContext';

/** 连续这么多页都被过滤完就停下，避免一直请求。 */
const MAX_EMPTY_LOADS = 5;

export default function AnswerScreen() {
  const { id, pagedId } = useLocalSearchParams<{
    id: string;
    pagedId?: string;
  }>();
  const visit = useAnswerPageVisit(id, pagedId);
  return <AnswerPager key={visit} />;
}

function AnswerPager() {
  const params = useLocalSearchParams<{
    id: string;
    title?: string;
    questionId?: string;
    sortBy?: string;
    readingMode?: string;
    answerScene?: string;
    memberId?: string;
    memberSort?: string;
  }>();
  const mode = useSettingsStore((state) => state.answerReadingMode);
  const answerContext = getAnswerReadingContext(params);
  if (params.readingMode !== 'detail' && mode === 'preview-list') {
    return (
      <AnswerPreviewList
        answerId={params.id}
        questionId={params.questionId}
        title={params.title}
        sortBy={params.sortBy}
        answerContext={answerContext}
      />
    );
  }
  return <AnswerDetailScreen />;
}

/** 每隔这么久挂一篇左右的回答，避免几篇的排版挤在同一帧。 */
const NEIGHBOR_MOUNT_DELAY_MS = 250;

function AnswerDetailScreen() {
  traceOpenMark('回答页');
  // 诊断：每次重渲染都计时，在下方 useLayoutEffect 汇总
  beginRenderPass('回答页重渲染');
  const params = useLocalSearchParams<{
    id: string;
    title?: string;
    questionId?: string;
    sortBy?: string;
    answerScene?: string;
    memberId?: string;
    memberSort?: string;
  }>();
  const { id, questionId: propQuestionId, sortBy = 'default' } = params;
  const answerContext = getAnswerReadingContext(params);
  const twoPane = useIsTwoPaneLayout();
  const titlePinned = usePinnedAnswerTitle();
  const router = useRouter();
  const navigation =
    useNavigation<
      NativeStackNavigationProp<{
        'answer/[id]': {
          id: string;
          pagedId?: string;
          questionId?: string;
          title?: string;
        };
      }>
    >();

  // 锁定初始 ID，避免滑动时 URL 参数改变导致重新触发 top-level loading
  const [initialEntry] = useState({
    id,
    title: params.title,
    questionId: propQuestionId,
  });
  const initialId = initialEntry.id;
  const initialTitle = initialEntry.title;

  const enableBrowseHistory = useSettingsStore((s) => s.enableBrowseHistory);

  const recordedIds = useRef(new Set<string>());

  useEffect(() => {
    if (enableBrowseHistory && initialId) {
      recordReadHistory({ content_token: initialId, content_type: 'answer' });
      recordedIds.current.add(initialId);
    }
  }, [enableBrowseHistory, initialId]);

  // 先获取选中回答，默认切换同题回答，明确的用户来源切换该用户的回答。
  const { data: initialAnswer, isGuest } = useAnswerDetailQuery(initialId, {
    questionId: initialEntry.questionId,
  });

  const questionId =
    answerContext.scene === 'question_feed'
      ? propQuestionId || initialAnswer?.question?.id
      : initialAnswer?.question?.id || initialEntry.questionId;

  const {
    data: answersData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isError: listFailed,
    isFetching: listFetching,
    refetch: refetchList,
    filteredIds,
    pagerKey,
    isQuestionSource,
    sessionVersion,
  } = useAnswerPagerSource({
    initialId,
    questionId,
    sortBy,
    context: answerContext,
    initialAnswer,
  });
  const readSession = useAnswerReadSession(pagerKey);
  const questionIdsByAnswer = useMemo(() => {
    const ids = new Map<string, string>();
    for (const page of answersData?.pages ?? []) {
      for (const item of page.data) {
        if (item.question?.id != null)
          ids.set(String(item.id), String(item.question.id));
      }
    }
    if (initialAnswer?.question?.id != null)
      ids.set(initialId, String(initialAnswer.question.id));
    return ids;
  }, [answersData, initialAnswer, initialId]);
  const endorsementSourcesByAnswer = useMemo(() => {
    const sources = new Map<string, AnswerEndorsementSource>();
    for (const page of answersData?.pages ?? []) {
      for (const item of page.data) {
        if (item.endorsements !== undefined) {
          const answerId = String(item.id);
          sources.set(answerId, {
            answerId,
            sessionVersion,
            endorsements: item.endorsements,
          });
        }
      }
    }
    return sources;
  }, [answersData, sessionVersion]);
  const [selection, setSelection] = useState({
    pagerKey,
    answerId: initialId,
  });
  const selectedId =
    selection.pagerKey === pagerKey ? selection.answerId : initialId;
  const pagerRef = useRef<PagerViewRef>(null);

  // 3. 构建 ID 列表
  // 打开动画期间只挂点开的这一篇；左右的回答等动画结束再挂、再取正文。
  const entering = usePaneEntering();
  const latestAnswerIds = useMemo(() => {
    if (entering) return [initialId];
    const listIds: string[] =
      answersData?.pages
        .flatMap((page) => page.data)
        .map((item) => item.id.toString())
        // 点开的和正在看的回答不受过滤影响，也保持它们在列表中的位置。
        .filter(
          (id) => id === initialId || id === selectedId || !filteredIds.has(id),
        ) || [];

    let combined = listIds;
    // 确保初始 ID 在列表中
    if (initialId && !listIds.includes(initialId)) {
      combined = [initialId, ...listIds];
    }
    // 列表刷新暂时未返回正在阅读的答案时，继续保留该页与它的正文。
    if (selectedId && !combined.includes(selectedId)) {
      combined = [...combined, selectedId];
    }

    // 使用 Set 去重
    return Array.from(new Set(combined));
  }, [answersData, entering, filteredIds, initialId, selectedId]);

  type PageMotion = 'idle' | 'dragging' | 'settling';
  const [pageMotion, setPageMotion] = useState<{
    pagerKey: string;
    state: PageMotion;
  }>({ pagerKey, state: 'idle' });
  const motion =
    pageMotion.pagerKey === pagerKey
      ? pageMotion
      : { pagerKey, state: 'idle' as const };
  const currentMotion = useRef(motion);
  currentMotion.current = motion;
  const committedPages = useRef({ pagerKey, ids: latestAnswerIds });
  // 手势期间不改变 native position 对应的答案；结束后再应用最新 API 顺序。
  const answerIds =
    motion.state !== 'idle' && committedPages.current.pagerKey === pagerKey
      ? committedPages.current.ids
      : latestAnswerIds;
  useLayoutEffect(() => {
    if (motion.state === 'idle')
      committedPages.current = { pagerKey, ids: answerIds };
  }, [answerIds, motion.state, pagerKey]);

  const initialPage = useMemo(() => {
    const index = answerIds.indexOf(initialId);
    return Math.max(index, 0);
  }, [answerIds, initialId]);

  const currentPage = Math.max(0, answerIds.indexOf(selectedId));
  const currentId = answerIds[currentPage];
  // 列表常有几十篇，一次全挂上会卡住几百毫秒。翻到附近才挂，挂过的留着，
  // 翻回去时阅读位置不变。
  const [mountedIds, setMountedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const unmountedNearby = answerIds
    .map((id, index) => ({ id, distance: Math.abs(index - currentPage) }))
    .filter(
      ({ id, distance }) =>
        distance <= ANSWER_PRELOAD_RADIUS && !mountedIds.has(id),
    )
    .sort((a, b) => a.distance - b.distance);
  // 当前这篇马上挂；已经开始左右翻时，露出来的相邻一篇也不能等。
  const neededNow = unmountedNearby.filter(
    ({ distance }) =>
      distance === 0 || (distance === 1 && motion.state !== 'idle'),
  );
  if (neededNow.length > 0) {
    setMountedIds(new Set([...mountedIds, ...neededNow.map(({ id }) => id)]));
  }
  const nextNeighborId =
    entering || neededNow.length > 0 ? undefined : unmountedNearby[0]?.id;
  useEffect(() => {
    if (!nextNeighborId) return;
    const timer = setTimeout(
      () => setMountedIds((ids) => new Set([...ids, nextNeighborId])),
      NEIGHBOR_MOUNT_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [nextNeighborId]);
  // 在打开的回答（或第一篇）上向右拖是返回，向左拖照常翻到下一篇；
  // 翻到其他回答后，左右滑动都用来翻回答。
  useSwipeBackMode(
    currentPage === 0 || currentId === initialId ? 'rightward' : 'off',
  );
  const headerState = useAnswerHeaderState(pagerKey, currentId);
  const { data: currentAnswer, isError: currentAnswerFailed } =
    useAnswerDetailQuery(currentId, {
      questionId:
        questionIdsByAnswer.get(currentId) ||
        (isQuestionSource || currentId === initialId ? questionId : undefined),
    });
  const headerQuestionId =
    currentAnswer?.question?.id ||
    questionIdsByAnswer.get(currentId) ||
    (isQuestionSource || currentId === initialId ? questionId : undefined);
  const headerTitle =
    currentAnswer?.question?.title ||
    (isQuestionSource || currentId === initialId
      ? initialAnswer?.question?.title || initialTitle
      : undefined);
  const pageListKey = JSON.stringify(answerIds);
  const currentPager = useRef({ pagerKey, pageListKey });
  currentPager.current = { pagerKey, pageListKey };
  const synchronizedPager = useRef<{
    pagerKey: string;
    pageListKey: string;
    index: number;
  } | null>(null);
  const nativePage = useRef({ pagerKey, pageListKey, index: currentPage });
  const pendingPage = useRef<{
    pagerKey: string;
    pageListKey: string;
    index: number;
  } | null>(null);
  const layoutRetry = useRef<typeof pendingPage.current>(null);
  const positionRetry = useRef<typeof pendingPage.current>(null);
  const retryPageSynchronization = useCallback(
    (reason: 'layout' | 'position') => {
      const pending = pendingPage.current;
      if (
        !pending ||
        currentMotion.current.state !== 'idle' ||
        currentPager.current.pagerKey !== pending.pagerKey ||
        currentPager.current.pageListKey !== pending.pageListKey
      )
        return;
      const retried = reason === 'layout' ? layoutRetry : positionRetry;
      if (retried.current === pending) return;
      retried.current = pending;
      // Reconcile native position with this revision of the answer list.
      // Retry once per signal type so a stale scroll event cannot form a loop.
      pagerRef.current?.setPageWithoutAnimation(pending.index);
    },
    [],
  );
  const handlePagerLayout = useCallback(
    (event: LayoutChangeEvent) => {
      if (
        currentPager.current.pagerKey !== pagerKey ||
        currentPager.current.pageListKey !== pageListKey ||
        event.nativeEvent.layout.width <= 0 ||
        event.nativeEvent.layout.height <= 0
      )
        return;
      retryPageSynchronization('layout');
    },
    [pageListKey, pagerKey, retryPageSynchronization],
  );

  useLayoutEffect(() => {
    const previous = synchronizedPager.current;
    synchronizedPager.current = { pagerKey, pageListKey, index: currentPage };
    if (previous?.pagerKey !== pagerKey) {
      pendingPage.current = null;
      nativePage.current = { pagerKey, pageListKey, index: currentPage };
      setPageMotion((current) =>
        current.pagerKey === pagerKey ? current : { pagerKey, state: 'idle' },
      );
      setSelection((current) =>
        current.pagerKey === pagerKey
          ? current
          : { pagerKey, answerId: initialId },
      );
      return;
    }
    if (previous.pageListKey === pageListKey) return;

    // API 顺序可以改变；按答案 ID 重新定位，不能把旧 index 解释为另一答案。
    pendingPage.current =
      previous.index === currentPage
        ? null
        : { pagerKey, pageListKey, index: currentPage };
    nativePage.current = { pagerKey, pageListKey, index: currentPage };
    pagerRef.current?.setPageWithoutAnimation(currentPage);
  }, [currentPage, initialId, pageListKey, pagerKey]);

  // 过滤可能让一整页都没有可看的回答，此时没有新的翻页动作来触发加载。
  const emptyLoads = useRef({ count: 0, length: 0 });
  useEffect(() => {
    if (
      // 双栏不能左右滑，多取的回答看不到。
      twoPane ||
      filteredIds.size === 0 ||
      currentPage < answerIds.length - 3 ||
      !hasNextPage ||
      isFetchingNextPage ||
      isFetchNextPageError
    )
      return;
    const state = emptyLoads.current;
    if (state.length !== answerIds.length) {
      state.length = answerIds.length;
      state.count = 0;
    }
    if (state.count >= MAX_EMPTY_LOADS) return;
    state.count++;
    void fetchNextPage();
  }, [
    answerIds.length,
    currentPage,
    fetchNextPage,
    filteredIds,
    hasNextPage,
    isFetchNextPageError,
    isFetchingNextPage,
    twoPane,
  ]);

  const [menuTarget, setMenuTarget] = useState<{
    pagerKey: string;
    answerId: string;
    scopeVersion: number;
  } | null>(null);
  useEffect(() => {
    setMenuTarget((target) =>
      target &&
      (target.pagerKey !== pagerKey ||
        target.answerId !== currentId ||
        target.scopeVersion !== headerState.scopeVersion)
        ? null
        : target,
    );
  }, [currentId, pagerKey, headerState.scopeVersion]);

  useNeighborAnswerPrefetch(answerIds, currentPage, !isGuest && !entering);

  useEffect(() => {
    if (
      enableBrowseHistory &&
      currentId &&
      !recordedIds.current.has(currentId)
    ) {
      recordReadHistory({ content_token: currentId, content_type: 'answer' });
      recordedIds.current.add(currentId);
    }
  }, [enableBrowseHistory, currentId]);

  const selectAnswer = (answerId: string) => {
    trace(
      `回答切换 → 第 ${answerIds.indexOf(answerId)} 篇（列表 ${answerIds.length} 篇）`,
    );
    setMenuTarget(null);
    headerState.restore(answerId);
    setSelection({ pagerKey, answerId });
    if (answerId !== currentId)
      navigation.setParams(
        isQuestionSource
          ? { id: answerId, pagedId: answerId }
          : {
              id: answerId,
              pagedId: answerId,
              questionId: questionIdsByAnswer.get(answerId),
              title: undefined,
            },
      );
  };

  // 诊断：本次重渲染已提交，汇总各子树耗时
  useLayoutEffect(() => {
    endRenderPass(`列表 ${answerIds.length} 篇`);
  });

  // Keep the visible query observer mounted through loading and failure.
  // Unmounting it while fetching causes retry-on-mount to restart a failed
  // initial answer indefinitely. Each page owns its loading/error state.
  return (
    <View className="flex-1">
      <DetailNavigationHeader
        screenTitle="回答"
        title={
          headerTitle || (currentAnswerFailed ? '标题加载失败' : '加载中...')
        }
        collapsed={headerState.collapsed}
        progress={headerState.headerProgress}
        floatingActions
        pinnedTitle={titlePinned}
        scrollOffset={headerState.scrollOffset}
        onBack={() => router.back()}
        onTitlePress={() => {
          const target = headerQuestionId;
          if (target) router.push(`/question/${target}`);
        }}
        onMore={
          headerQuestionId && currentId
            ? () => {
                if (
                  headerState.activeAnswerId.value !== currentId ||
                  headerState.activeScopeVersion.value !==
                    headerState.scopeVersion
                )
                  return;
                setMenuTarget({
                  pagerKey,
                  answerId: currentId,
                  scopeVersion: headerState.scopeVersion,
                });
              }
            : undefined
        }
        author={
          currentAnswer?.author
            ? {
                name: currentAnswer.author.name || '知乎用户',
                avatarUrl: currentAnswer.author.avatar_url,
                onPress: () => {
                  const token =
                    currentAnswer.author.url_token || currentAnswer.author.id;
                  if (token) router.push(`/user/${token}`);
                },
              }
            : undefined
        }
      />

      <PagerView
        ref={pagerRef}
        nativeID={Platform.OS === 'android' ? 'answer-detail-pager' : undefined}
        key={pagerKey}
        style={{ flex: 1 }}
        initialPage={initialPage}
        scrollEnabled={!twoPane}
        offscreenPageLimit={ANSWER_PRELOAD_RADIUS}
        onLayout={handlePagerLayout}
        onPageScrollStateChanged={(event) => {
          if (
            currentPager.current.pagerKey !== pagerKey ||
            currentPager.current.pageListKey !== pageListKey
          )
            return;
          const state = event.nativeEvent.pageScrollState;
          if (state !== 'idle' && state !== 'dragging' && state !== 'settling')
            return;
          // 没取到，或连续几页都被过滤时，在末尾再滑一下就接着取；
          // 只剩一页时没有翻页事件可用。
          if (
            state === 'dragging' &&
            !listFetching &&
            currentPage >= answerIds.length - 1
          ) {
            emptyLoads.current.count = 0;
            if (hasNextPage) void fetchNextPage();
            else if (listFailed && !answersData) void refetchList();
          }
          if (state !== 'idle') {
            // settling 也涵盖未经过 dragging 的辅助功能翻页。
            pendingPage.current = null;
          } else if (currentMotion.current.state !== 'idle') {
            const page = nativePage.current;
            if (
              page.pagerKey === pagerKey &&
              page.pageListKey === pageListKey
            ) {
              const settledId = answerIds[page.index];
              if (settledId) selectAnswer(settledId);
            }
          }
          currentMotion.current = { pagerKey, state };
          setPageMotion({ pagerKey, state });
        }}
        onPageScroll={(event) => {
          if (
            currentPager.current.pagerKey !== pagerKey ||
            currentPager.current.pageListKey !== pageListKey
          )
            return;
          const { position, offset } = event.nativeEvent;
          if (!Number.isInteger(position) || !Number.isFinite(offset)) return;
          if (Math.abs(offset) > 0.001) {
            // 实际移动证明一次新导航已开始；无动画定位不会产生中间 offset。
            pendingPage.current = null;
            if (currentMotion.current.state === 'idle') {
              currentMotion.current = { pagerKey, state: 'settling' };
              setPageMotion({ pagerKey, state: 'settling' });
            }
          } else if (answerIds[position]) {
            const pending = pendingPage.current;
            if (
              pending?.pagerKey === pagerKey &&
              pending.pageListKey === pageListKey
            ) {
              if (position !== pending.index) {
                retryPageSynchronization('position');
                return;
              }
              pendingPage.current = null;
            }
            nativePage.current = { pagerKey, pageListKey, index: position };
          }
        }}
        onPageSelected={(e) => {
          if (
            currentPager.current.pagerKey !== pagerKey ||
            currentPager.current.pageListKey !== pageListKey
          )
            return;
          const newIndex = e.nativeEvent.position;
          if (!Number.isInteger(newIndex) || !answerIds[newIndex]) return;
          const pending = pendingPage.current;
          if (
            pending?.pagerKey === pagerKey &&
            pending.pageListKey === pageListKey
          ) {
            if (newIndex !== pending.index) {
              retryPageSynchronization('position');
              return;
            }
            pendingPage.current = null;
          }
          const newId = answerIds[newIndex];
          if (newId) {
            nativePage.current = { pagerKey, pageListKey, index: newIndex };
            selectAnswer(newId);
          }

          // 如果滑到了最后几个，预加载下一页 ID
          if (
            !twoPane &&
            newIndex >= answerIds.length - 3 &&
            hasNextPage &&
            !isFetchingNextPage
          ) {
            fetchNextPage();
          }
        }}
      >
        {answerIds.map((aid, index) => (
          <View key={aid} className="flex-1" onLayout={handlePagerLayout}>
            {mountedIds.has(aid) ? (
              <AnswerDetailView
                id={aid}
                readSession={readSession}
                endorsementSource={endorsementSourcesByAnswer.get(aid)}
                // Answers to the same question can show its title at once.
                initialTitle={
                  aid === initialId ||
                  isQuestionSource ||
                  (questionId !== undefined &&
                    questionIdsByAnswer.get(aid) === String(questionId))
                    ? initialTitle
                    : undefined
                }
                questionId={
                  questionIdsByAnswer.get(aid) ||
                  (isQuestionSource || aid === initialId
                    ? String(questionId ?? '') || undefined
                    : undefined)
                }
                isFocused={index === currentPage}
                isPreloading={
                  index !== currentPage &&
                  Math.abs(index - currentPage) <= ANSWER_PRELOAD_RADIUS
                }
                onHeaderScroll={headerState.onHeaderScroll}
                activeAnswerId={headerState.activeAnswerId}
                activeScopeVersion={headerState.activeScopeVersion}
                scopeVersion={headerState.scopeVersion}
              />
            ) : null}
          </View>
        ))}
      </PagerView>
      <ShareMenu
        visible={
          menuTarget?.pagerKey === pagerKey &&
          menuTarget.answerId === currentId &&
          menuTarget.scopeVersion === headerState.scopeVersion
        }
        onClose={() =>
          setMenuTarget((target) =>
            target?.pagerKey === pagerKey &&
            target.answerId === currentId &&
            target.scopeVersion === headerState.scopeVersion
              ? null
              : target,
          )
        }
        type="question"
        data={
          headerQuestionId
            ? {
                id: headerQuestionId,
                title: headerTitle,
              }
            : null
        }
      />
    </View>
  );
}
