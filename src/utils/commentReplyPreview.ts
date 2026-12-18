import type { CommentItem } from '@/api/zhihu';

/** 评论下方最多预览几条回复。 */
export const COMMENT_REPLY_PREVIEW_LIMIT = 2;

/**
 * 评论下方的回复预览：最多显示两条；回复总数超过已显示的条数时才需要
 * 「查看全部 N 条回复」，只有一条回复且已显示时不再重复提示。
 */
export function getCommentReplyPreview(item: CommentItem): {
  replies: CommentItem[];
  hasMore: boolean;
} {
  const replies = (item.child_comments || []).slice(
    0,
    COMMENT_REPLY_PREVIEW_LIMIT,
  );
  return { replies, hasMore: item.child_comment_count > replies.length };
}
