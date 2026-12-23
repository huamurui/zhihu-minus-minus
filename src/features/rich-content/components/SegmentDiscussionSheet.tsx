import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  type TextInputInstance,
  View,
} from 'react-native';
import {
  type CommentItem,
  createAnswerSegmentComment,
  deleteComment,
  parseAnswerSegmentCommentContext,
  parseAnswerSegmentCommentTarget,
} from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import { CommentActionSheet } from '@/components/CommentActionSheet';
import { CommentBubbleIcon } from '@/components/CommentBubbleIcon';
import type { CommentDraft } from '@/components/CommentComposer';
import {
  CommentComposerSurface,
  CommentListItem,
  CommentQuoteCard,
  canDeleteCommentItem,
} from '@/components/CommentSectionParts';
import { ListFooter } from '@/components/ListFooter';
import { BottomSheet } from '@/components/overlays/BottomSheet';
import { SheetScrollView } from '@/components/overlays/SheetScrollView';
import { QueryErrorView } from '@/components/QueryErrorView';
import { Text, useRuntimeThemeColors } from '@/components/Themed';
import { usePaneDimensions } from '@/features/adaptive-layout/PaneContext';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import {
  useCommentListQuery,
  useCommentStickers,
} from '@/hooks/useCommentQueries';
import { getSegmentCommentCountKey } from '@/hooks/useSegmentCommentCount';
import { getAuthSessionVersion } from '@/store/useAuthStore';
import { serializeParentComment } from '@/utils/commentRoute';
import { showToast } from '@/utils/toast';
import { buildZhihuContent, buildZhihuImageHtml } from '@/utils/zhihuContent';
import { getZhihuErrorMessage } from '@/utils/zhihuError';
import type { RichContentObjectType } from '../types';

export interface ActiveSegmentSheetData {
  pid: string;
  text: string;
  reactionText: string;
  copyText: string;
  is_like: boolean;
  like_count: number;
  comment_count: number;
  seg_ids?: string[] | string;
  startIndex: number;
  endIndex: number;
  isSpan?: boolean;
}

interface SegmentDiscussionSheetProps {
  visible: boolean;
  answerId: string;
  type: RichContentObjectType;
  segment: ActiveSegmentSheetData | null;
  likePending: boolean;
  onToggleLike: (segment: ActiveSegmentSheetData) => void;
  onClose: () => void;
  onRefresh?: () => void;
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function SegmentDiscussionSheet({
  visible,
  answerId,
  type,
  segment,
  likePending,
  onToggleLike,
  onClose,
  onRefresh,
}: SegmentDiscussionSheetProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const themeColors = useRuntimeThemeColors();
  const { width: paneWidth } = usePaneDimensions();
  const parentSessionVersion = useRef(getAuthSessionVersion()).current;
  const inputRef = useRef<TextInputInstance>(null);

  const [inputText, setInputText] = useState('');
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [excerptExpanded, setExcerptExpanded] = useState(false);
  const [commentAction, setCommentAction] = useState<{
    id: string | number;
    htmlContent: string;
    authorName: string;
    canDelete: boolean;
  } | null>(null);

  const segIds = segment?.seg_ids;
  const segmentId = Array.isArray(segIds) ? segIds.join(',') : segIds;
  const selectedText = useMemo(() => {
    if (!segment) return '';
    return segment.text.slice(
      segment.startIndex || 0,
      segment.endIndex || segment.text.length,
    );
  }, [segment]);
  const excerptText = useMemo(() => {
    if (!segment) return '';
    return selectedText.trim() || segment.text;
  }, [segment, selectedText]);

  const segmentTarget = useMemo(
    () =>
      segmentId
        ? parseAnswerSegmentCommentTarget({ id: answerId, type, segmentId })
        : null,
    [answerId, type, segmentId],
  );
  const segmentContext = useMemo(() => {
    if (!segment || segment.isSpan || !segmentId) return null;
    return parseAnswerSegmentCommentContext({
      id: answerId,
      type,
      segmentId,
      text: selectedText,
      pid: segment.pid,
      startOffset: segment.startIndex,
      endOffset: segment.endIndex,
    });
  }, [answerId, type, segment, segmentId, selectedText]);

  const draftKey = segment
    ? `${answerId}:${segment.pid}:${segment.startIndex}:${segment.endIndex}`
    : '';
  const activeDraftKeyRef = useRef(draftKey);
  activeDraftKeyRef.current = draftKey;
  const previousDraftKey = useRef(draftKey);
  useEffect(() => {
    if (!visible) {
      setInputText('');
      setReplyTo(null);
      setExcerptExpanded(false);
      setCommentAction(null);
      return;
    }
    if (previousDraftKey.current === draftKey) return;
    previousDraftKey.current = draftKey;
    setInputText('');
    setReplyTo(null);
    setExcerptExpanded(false);
    setCommentAction(null);
  }, [visible, draftKey]);

  const {
    data,
    comments,
    isLoading,
    isError,
    isFetchingNextPage,
    isFetchNextPageError,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useCommentListQuery({
    id: answerId,
    type,
    segmentId,
    segmentTarget,
    orderBy: 'score',
    enabled: visible && Boolean(segmentTarget),
    staleTime: 60_000,
  });
  const stickers = useCommentStickers(comments);

  const firstPage = data?.pages[0];
  const apiCommentCount = isNonNegativeSafeInteger(
    firstPage?.counts?.total_counts,
  )
    ? firstPage.counts.total_counts
    : isNonNegativeSafeInteger(firstPage?.paging?.totals)
      ? firstPage.paging.totals
      : undefined;
  const fallbackCommentCount = segment?.comment_count ?? 0;
  const resolvedCommentCount =
    apiCommentCount ??
    (fallbackCommentCount > 0 ? fallbackCommentCount : undefined);

  const captureMutationTargetKeys = () => ({
    listQueryKey: ['comments', answerId, type, segmentId, 'score'] as const,
    countQueryKey: segmentTarget
      ? getSegmentCommentCountKey(segmentTarget, getAuthSessionVersion())
      : null,
    draftKey,
  });

  const invalidateCapturedComments = async (
    keys: ReturnType<typeof captureMutationTargetKeys>,
  ) => {
    const listFilter = { queryKey: keys.listQueryKey, exact: true };
    await queryClient.cancelQueries(listFilter);
    void queryClient.invalidateQueries(listFilter);
    if (keys.countQueryKey) {
      const countFilter = { queryKey: keys.countQueryKey, exact: true };
      await queryClient.cancelQueries(countFilter);
      void queryClient.invalidateQueries(countFilter);
    }
  };

  const postMutation = useMutation({
    onMutate: () => captureMutationTargetKeys(),
    mutationFn: async ({ text, images }: CommentDraft) => {
      if (!segmentContext) {
        throw new Error('该划线暂不支持直接发布评论');
      }
      const imageHtml = images.map(buildZhihuImageHtml).join('<br/>');
      const content = buildZhihuContent(text, imageHtml);
      return createAnswerSegmentComment(segmentContext, content, replyTo?.id);
    },
    onSuccess: async (_comment, _draft, keys) => {
      if (keys && keys.draftKey === activeDraftKeyRef.current) {
        setInputText('');
        setReplyTo(null);
      }
      if (keys) {
        await invalidateCapturedComments(keys);
      }
      onRefresh?.();
      showToast('评论已发布');
    },
    onError: (error) => {
      showToast(`发送失败：${getZhihuErrorMessage(error)}`);
    },
  });

  const deleteMutation = useMutation({
    onMutate: () => captureMutationTargetKeys(),
    mutationFn: async (commentId: string | number) => {
      const response = await deleteComment(commentId);
      if (!response.success) throw new Error('知乎未确认评论删除成功');
      return response;
    },
    onSuccess: async (_response, _commentId, keys) => {
      if (keys) {
        await invalidateCapturedComments(keys);
      }
      onRefresh?.();
      showToast('已删除');
    },
    onError: (error) => {
      showToast(`删除失败：${getZhihuErrorMessage(error)}`);
    },
  });

  const canPostComment = segmentContext !== null;
  const likeDisabled =
    likePending ||
    !segment?.seg_ids ||
    (Boolean(segment.isSpan) && !segment.is_like);
  // 与评论页一致：减去头像(32) + 间距(12) + 左右padding(30)
  const commentContentWidth = Math.max(160, paneWidth - 32 - 12 - 30);

  const openFullComments = (withSegmentId: boolean) => {
    if (!segment) return;
    onClose();
    const queryParams = [
      `type=${type}`,
      withSegmentId && segmentId
        ? `segmentId=${encodeURIComponent(segmentId)}`
        : null,
      withSegmentId && !segment.isSpan
        ? `pid=${encodeURIComponent(segment.pid)}`
        : null,
      withSegmentId && !segment.isSpan
        ? `startOffset=${segment.startIndex}`
        : null,
      withSegmentId && !segment.isSpan ? `endOffset=${segment.endIndex}` : null,
      selectedText.trim()
        ? `text=${encodeURIComponent(withSegmentId ? selectedText : excerptText)}`
        : null,
    ]
      .filter(Boolean)
      .join('&');
    router.push(`/comments/${answerId}?${queryParams}`);
  };

  const goToProfile = (token: string) => {
    if (!token) return;
    onClose();
    router.push(`/user/${token}`);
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

  const renderComment = ({ item }: { item: CommentItem }) => (
    <CommentListItem
      item={item}
      stickers={stickers}
      contentWidth={commentContentWidth}
      canPostComment={canPostComment}
      isSubmitting={postMutation.isPending}
      isDeleting={deleteMutation.isPending}
      onPressProfile={goToProfile}
      onPressReply={(target) => {
        setReplyTo({
          id: String(target.id),
          name: target.author.member.name,
        });
        inputRef.current?.focus();
      }}
      onPressDelete={requestDelete}
      onLongPress={(target) =>
        setCommentAction({
          id: target.id,
          htmlContent: target.content,
          authorName: target.author.member.name,
          canDelete: canDeleteCommentItem(target),
        })
      }
      onPressReplies={(target) => {
        onClose();
        router.push(
          `/comments/replies/${target.id}?parent=${encodeURIComponent(
            serializeParentComment(target, parentSessionVersion),
          )}&resourceId=${encodeURIComponent(answerId)}&resourceType=answers`,
        );
      }}
    />
  );

  const listHeader = segment ? (
    <View>
      <CommentQuoteCard
        text={excerptText}
        numberOfLines={excerptExpanded ? null : 4}
        onPress={() => setExcerptExpanded((prev) => !prev)}
        footer={
          <View style={styles.actionBar}>
            <BouncyButton
              testID="segment-sheet-like"
              disabled={likeDisabled}
              onPress={() => onToggleLike(segment)}
              style={[
                styles.actionPill,
                {
                  backgroundColor: themeColors.backgroundSecondary,
                  borderColor: themeColors.border,
                  opacity: likeDisabled ? 0.45 : 1,
                },
              ]}
            >
              <Ionicons
                name={segment.is_like ? 'heart' : 'heart-outline'}
                size={15}
                color={segment.is_like ? themeColors.danger : themeColors.text}
              />
              <Text
                style={[
                  styles.actionPillText,
                  {
                    color: segment.is_like
                      ? themeColors.danger
                      : themeColors.text,
                  },
                ]}
              >
                {segment.like_count || 0} 赞同
              </Text>
            </BouncyButton>

            <BouncyButton
              testID="segment-sheet-copy"
              onPress={async () => {
                await Clipboard.setStringAsync(segment.copyText);
                showToast('已复制');
              }}
              style={[
                styles.actionPill,
                {
                  backgroundColor: themeColors.backgroundSecondary,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <Ionicons
                name="copy-outline"
                size={14}
                color={themeColors.text}
              />
              <Text
                style={[styles.actionPillText, { color: themeColors.text }]}
              >
                复制
              </Text>
            </BouncyButton>

            <BouncyButton
              testID="segment-sheet-discussion"
              onPress={() => openFullComments(false)}
              style={[
                styles.actionPill,
                {
                  backgroundColor: themeColors.backgroundSecondary,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <CommentBubbleIcon size={13} color={themeColors.text} />
              <Text
                style={[styles.actionPillText, { color: themeColors.text }]}
              >
                查看详细讨论
              </Text>
            </BouncyButton>
          </View>
        }
      />

      <View
        style={[
          styles.sectionHeader,
          { borderBottomColor: themeColors.border },
        ]}
      >
        <Text
          testID="segment-sheet-comment-heading"
          style={[styles.sectionTitle, { color: themeColors.text }]}
        >
          {resolvedCommentCount === undefined
            ? '划线评论'
            : `${resolvedCommentCount} 条划线评论`}
        </Text>
        {segmentTarget && (
          <BouncyButton
            testID="segment-sheet-open-full"
            onPress={() => openFullComments(true)}
            style={styles.fullLinkButton}
          >
            <Text style={[styles.fullLinkText, { color: themeColors.link }]}>
              全屏查看
            </Text>
          </BouncyButton>
        )}
      </View>
    </View>
  ) : undefined;

  const disabledHint = segment?.isSpan
    ? '跨段划线可以查看评论，如需发布请返回正文选择单段文字。'
    : '这个知识点链接暂不支持评论。请返回正文重新选择知识点。';

  return (
    <BottomSheet
      visible={visible && Boolean(segment)}
      onClose={onClose}
      keyboardAvoiding
      height="78%"
      maxHeight="85%"
      title={
        resolvedCommentCount === undefined
          ? '段落讨论'
          : `段落讨论 (${resolvedCommentCount})`
      }
      contentStyle={styles.sheetContent}
    >
      <View style={styles.container}>
        <FlatList
          data={comments}
          renderItem={renderComment}
          keyExtractor={(item) => String(item.id)}
          renderScrollComponent={(props) => <SheetScrollView {...props} />}
          ListHeaderComponent={listHeader}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
              void fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            !segmentTarget ? (
              <View style={styles.stateBox}>
                <Text type="secondary" className="text-sm">
                  暂无关联评论
                </Text>
              </View>
            ) : isLoading ? (
              <View style={styles.stateBox}>
                <ActivityIndicator />
              </View>
            ) : isError ? (
              <View style={styles.stateBox}>
                <QueryErrorView message="评论加载失败" onRetry={refetch} />
              </View>
            ) : (
              <View style={styles.stateBox}>
                <Text type="secondary" className="text-sm">
                  暂无评论 喵~
                </Text>
              </View>
            )
          }
          ListFooterComponent={
            <ListFooter
              count={comments.length}
              loading={isFetchingNextPage}
              hasMore={hasNextPage}
              failed={isFetchNextPageError}
              failedText="更多评论加载失败"
              onRetry={() => void fetchNextPage()}
              inset={false}
            />
          }
        />

        <View style={styles.composerBarWrap}>
          <CommentComposerSurface
            canPostComment={canPostComment}
            disabledHint={disabledHint}
            inputRef={inputRef}
            inputText={inputText}
            isSubmitting={postMutation.isPending}
            onChangeText={setInputText}
            onSubmit={async (draft) => {
              await postMutation.mutateAsync(draft);
            }}
            onCancelReply={() => setReplyTo(null)}
            replyToName={replyTo?.name}
          />
        </View>
      </View>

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
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetContent: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 12,
  },
  actionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionPillText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  fullLinkButton: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 6,
  },
  fullLinkText: {
    fontSize: 13,
    fontWeight: '500',
  },
  stateBox: {
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerLoader: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  composerBarWrap: {
    paddingHorizontal: 15,
    paddingTop: 8,
    paddingBottom: 4,
  },
});
