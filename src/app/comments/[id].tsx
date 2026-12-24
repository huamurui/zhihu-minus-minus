import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  View as NativeView,
  StyleSheet,
  type TextInputInstance,
} from 'react-native';
import Reanimated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  type CommentItem,
  type CommentResourceType,
  createAnswerComment,
  createAnswerSegmentComment,
  createArticleComment,
  createCommentV5,
  createPinComment,
  createQuestionComment,
  deleteComment,
  parseAnswerSegmentCommentContext,
  parseAnswerSegmentCommentTarget,
} from '@/api/zhihu';
import { CommentActionSheet } from '@/components/CommentActionSheet';
import type { CommentDraft } from '@/components/CommentComposer';
import {
  COMMENT_CARD_MARGIN,
  CommentComposerSurface,
  CommentListItem,
  CommentQuoteCard,
  canDeleteCommentItem,
} from '@/components/CommentSectionParts';
import { ListFooter } from '@/components/ListFooter';
import { ListRefreshControl } from '@/components/ListRefreshControl';
import { QueryErrorView } from '@/components/QueryErrorView';
import { SortOptions } from '@/components/SortOptions';
import { useIsLiquidGlassActive } from '@/components/surfaces/FloatingSurface';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { usePaneDimensions } from '@/features/adaptive-layout/PaneContext';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useCommentKeyboardLayout } from '@/hooks/useCommentKeyboardLayout';
import {
  useCommentListQuery,
  useCommentStickers,
} from '@/hooks/useCommentQueries';
import { useListPreload } from '@/hooks/useListPreload';
import { getSegmentCommentCountKey } from '@/hooks/useSegmentCommentCount';
import { getAuthSessionVersion } from '@/store/useAuthStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { serializeParentComment } from '@/utils/commentRoute';
import { revealListItemTop } from '@/utils/revealListItem';
import { showToast } from '@/utils/toast';
import { buildZhihuContent, buildZhihuImageHtml } from '@/utils/zhihuContent';
import { getZhihuErrorMessage } from '@/utils/zhihuError';

const COMMENT_ORDERS = [
  { value: 'score', label: '默认' },
  { value: 'ts', label: '最新' },
] as const;
/** 输入框上方自带的留白。列表底部不再算它，末尾的文字才上下居中。 */
const INPUT_BAR_GAP = 8;

export default function CommentScreen() {
  const { id, type, segmentId, count, text, pid, startOffset, endOffset } =
    useLocalSearchParams<{
      id: string;
      type: string;
      segmentId?: string;
      count?: string;
      text?: string;
      pid?: string;
      startOffset?: string;
      endOffset?: string;
    }>();
  const router = useRouter();
  const parentSessionVersion = React.useRef(getAuthSessionVersion()).current;
  const listPreload = useListPreload(0.3);
  const [inputText, setInputText] = useState('');
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [commentAction, setCommentAction] = useState<{
    id: string | number;
    htmlContent: string;
    authorName: string;
    canDelete: boolean;
  } | null>(null);
  const inputRef = React.useRef<TextInputInstance>(null);
  const queryClient = useQueryClient();
  const _insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const useGlass = useIsLiquidGlassActive();
  const tintColor = useThemeColor({}, 'link');
  const { width: paneWidth } = usePaneDimensions();
  // 减去头像(32) + 间距(12) + 左右padding(30) + 卡片两侧的间隙
  const contentWidth = paneWidth - 32 - 12 - 30 - COMMENT_CARD_MARGIN * 2;
  const insets = _insets;
  const commentResourceType: CommentResourceType =
    type === 'question'
      ? 'questions'
      : type === 'article'
        ? 'articles'
        : type === 'pin'
          ? 'pins'
          : 'answers';
  const isSegmentDiscussion = segmentId !== undefined;
  const segmentRoute = {
    id,
    type,
    segmentId,
    text,
    pid,
    startOffset,
    endOffset,
  };
  const segmentTarget = isSegmentDiscussion
    ? parseAnswerSegmentCommentTarget(segmentRoute)
    : null;
  const segmentContext = isSegmentDiscussion
    ? parseAnswerSegmentCommentContext(segmentRoute)
    : null;
  const canPostComment = !isSegmentDiscussion || segmentContext !== null;
  const segmentPostingHint = segmentTarget
    ? '这个知识点链接缺少完整的原文位置。可以查看评论，请返回正文重新选择知识点后发布。'
    : '这个知识点链接暂不支持评论。请返回正文重新选择知识点。';

  const { containerRef, onContainerLayout, inputBarAnimatedStyle } =
    useCommentKeyboardLayout(insets.bottom);

  const [inputBarHeight, setInputBarHeight] = useState(80 + insets.bottom);
  const [orderBy, setOrderBy] = useState<'score' | 'ts'>('score');
  // 放在页面上而不是每一行里：行滑出屏幕会被复用，展开状态不能跟着丢或串到别的评论。
  const [expandedReplies, setExpandedReplies] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const expandRepliesInline = useSettingsStore(
    (state) => state.expandRepliesInline,
  );
  const listRef = React.useRef<FlashListRef<CommentItem>>(null);
  const toggleReplies = (item: CommentItem) => {
    const next = new Set(expandedReplies);
    if (next.delete(String(item.id))) {
      revealListItemTop(listRef.current, comments.indexOf(item));
    } else {
      next.add(String(item.id));
    }
    setExpandedReplies(next);
  };
  const {
    comments,
    isLoading,
    isError,
    error,
    isFetchNextPageError,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    isFetching,
    refetch,
    refresh,
    refreshing,
  } = useCommentListQuery({ id, type, segmentId, segmentTarget, orderBy });

  const stickers = useCommentStickers(comments);

  const mutation = useMutation({
    mutationFn: async ({ text: commentText, images }: CommentDraft) => {
      const imageHtml = images.map(buildZhihuImageHtml).join('<br/>');
      const content = buildZhihuContent(commentText, imageHtml);
      if (isSegmentDiscussion) {
        if (!segmentContext) throw new Error(segmentPostingHint);
        return createAnswerSegmentComment(segmentContext, content, replyTo?.id);
      }
      if (replyTo) {
        return createCommentV5(
          commentResourceType,
          id as string,
          content,
          replyTo.id,
        );
      }
      if (type === 'question')
        return createQuestionComment(id as string, content);
      if (type === 'article')
        return createArticleComment(id as string, content);
      if (type === 'pin') return createPinComment(id as string, content);
      return createAnswerComment(id as string, content);
    },
    onMutate: () =>
      segmentContext
        ? getSegmentCommentCountKey(segmentContext, getAuthSessionVersion())
        : undefined,
    onSuccess: async (_comment, _draft, segmentCountKey) => {
      showToast(replyTo ? '回复成功喵！' : '发布成功喵！');
      setInputText('');
      setReplyTo(null);
      refetch();
      if (replyTo) {
        void queryClient.invalidateQueries({
          queryKey: ['replies', replyTo.id],
        });
      }
      if (segmentCountKey) {
        const filter = { queryKey: segmentCountKey, exact: true };
        // 发布前发出的计数请求不能覆盖这次失效。
        await queryClient.cancelQueries(filter);
        void queryClient.invalidateQueries(filter);
      }
    },
    onError: (err: unknown) =>
      Alert.alert('发布失败', getZhihuErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (commentId: string | number) => {
      const response = await deleteComment(commentId);
      if (!response.success) throw new Error('知乎未确认评论删除成功');
      return response;
    },
    onSuccess: () => {
      setCommentAction(null);
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['comments'] });
      showToast('评论已删除喵！');
    },
    onError: (err: unknown) =>
      Alert.alert('删除失败', getZhihuErrorMessage(err)),
  });

  const submitComment = async (draft: CommentDraft) => {
    await mutation.mutateAsync(draft);
  };

  const goToProfile = (urlToken: string | number) => {
    if (urlToken) router.push(`/user/${urlToken}`);
  };

  const requestDelete = (commentId: string | number) => {
    Alert.alert('确认删除', '确定要删除这条评论吗？此操作不可撤销喵。', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => deleteMutation.mutate(commentId),
      },
    ]);
  };

  const handleLongPressComment = (item: CommentItem) => {
    setCommentAction({
      id: item.id,
      htmlContent: item.content,
      authorName: item.author.member.name,
      canDelete: canDeleteCommentItem(item),
    });
  };

  const renderComment = ({ item }: { item: CommentItem }) => (
    <CommentListItem
      card
      item={item}
      stickers={stickers}
      contentWidth={contentWidth}
      canPostComment={canPostComment}
      isSubmitting={mutation.isPending}
      isDeleting={deleteMutation.isPending}
      onPressProfile={goToProfile}
      onPressReply={(target) => {
        setReplyTo({
          id: target.id as string,
          name: target.author.member.name,
        });
        inputRef.current?.focus();
      }}
      onPressDelete={requestDelete}
      onLongPress={handleLongPressComment}
      repliesExpanded={expandedReplies.has(String(item.id))}
      onToggleReplies={expandRepliesInline ? toggleReplies : undefined}
      onPressReplies={(target) =>
        router.push(
          `/comments/replies/${target.id}?parent=${encodeURIComponent(
            serializeParentComment(target, parentSessionVersion),
          )}&resourceId=${encodeURIComponent(
            String(id),
          )}&resourceType=${encodeURIComponent(commentResourceType)}`,
        )
      }
    />
  );

  return (
    <NativeView
      ref={containerRef}
      collapsable={false}
      onLayout={onContainerLayout}
      className="flex-1"
      style={{ backgroundColor: Colors[colorScheme].background }}
    >
      <Stack.Screen
        options={{
          title: `评论${count ? ` (${count})` : ''}`,
          headerRight: () =>
            !isSegmentDiscussion && (
              <View
                style={{
                  marginRight: useGlass ? 0 : 7,
                  backgroundColor: 'transparent',
                }}
              >
                <SortOptions
                  options={COMMENT_ORDERS}
                  value={orderBy}
                  onChange={setOrderBy}
                />
              </View>
            ),
        }}
      />

      <View style={StyleSheet.absoluteFill}>
        <FlashList
          ref={listRef}
          data={comments}
          renderItem={renderComment}
          extraData={expandedReplies}
          keyExtractor={(item: CommentItem) => item.id.toString()}
          {...({ estimatedItemSize: 120 } as object)}
          refreshControl={
            <ListRefreshControl
              loading={isLoading}
              refreshing={refreshing}
              onRefresh={() => void refresh()}
              // 列表顶上自己留了 8，圈往下移一半才在正中。
              indicatorTop={4}
            />
          }
          onEndReached={() =>
            hasNextPage &&
            !isFetching &&
            !isFetchNextPageError &&
            fetchNextPage()
          }
          {...listPreload}
          keyboardDismissMode="on-drag"
          contentContainerStyle={{
            paddingBottom: Math.max(0, inputBarHeight - INPUT_BAR_GAP),
            paddingTop: 8,
          }}
          ListHeaderComponent={text ? <CommentQuoteCard text={text} /> : null}
          ListFooterComponent={
            <ListFooter
              cardGap={8}
              count={comments.length}
              loading={isFetchingNextPage}
              hasMore={hasNextPage}
              failed={isFetchNextPageError}
              failedText="更多评论加载失败"
              onRetry={() => void fetchNextPage()}
              inset={false}
            />
          }
          ListEmptyComponent={
            isLoading ? (
              <View className="flex-1 items-center justify-center mt-[100px] bg-transparent">
                <ActivityIndicator size="large" color={tintColor} />
              </View>
            ) : isError ? (
              <QueryErrorView
                message="评论加载失败"
                error={error}
                onRetry={() => void refetch()}
              />
            ) : (
              <View className="flex-1 items-center justify-center mt-[100px] bg-transparent">
                <Text type="secondary">
                  {isSegmentDiscussion && !segmentTarget
                    ? segmentPostingHint
                    : '暂无评论 喵~'}
                </Text>
              </View>
            )
          }
        />
      </View>

      {/* 输入框：按页面与键盘的实际重叠定位，兼容 Android 窗口缩放。 */}
      <Reanimated.View
        onLayout={(event) => setInputBarHeight(event.nativeEvent.layout.height)}
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            paddingHorizontal: 15,
            paddingTop: INPUT_BAR_GAP,
          },
          inputBarAnimatedStyle,
        ]}
        pointerEvents="box-none"
      >
        <CommentComposerSurface
          canPostComment={canPostComment}
          disabledHint={segmentPostingHint}
          inputRef={inputRef}
          inputText={inputText}
          isSubmitting={mutation.isPending}
          onChangeText={setInputText}
          onSubmit={submitComment}
          onCancelReply={() => setReplyTo(null)}
          replyToName={replyTo?.name}
        />
      </Reanimated.View>

      <CommentActionSheet
        visible={commentAction !== null}
        htmlContent={commentAction?.htmlContent ?? null}
        authorName={commentAction?.authorName ?? null}
        canDelete={commentAction?.canDelete ?? false}
        onDelete={() => {
          if (commentAction) requestDelete(commentAction.id);
        }}
        onClose={() => setCommentAction(null)}
      />
    </NativeView>
  );
}
