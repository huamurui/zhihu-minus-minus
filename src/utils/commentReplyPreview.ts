import type { CommentItem } from '@/api/zhihu';

/** 评论下方最多预览几条回复。 */
export const COMMENT_REPLY_PREVIEW_LIMIT = 2;

/**
 * 评论下方的回复预览：最多显示两条；回复总数超过已显示的条数时才显示入口，
 * 只有一条回复且已显示时不再重复提示。
 */
export function getCommentReplyPreview(item: CommentItem): {
  replies: CommentItem[];
  hasMore: boolean;
  moreLabel: string;
} {
  const replies = (item.child_comments || []).slice(
    0,
    COMMENT_REPLY_PREVIEW_LIMIT,
  );
  const count = item.child_comment_count;
  return {
    replies,
    hasMore: count > replies.length,
    // 接口有时只给回复数、不带回复内容，一条都没显示时不说「全部」。
    moreLabel:
      replies.length === 0
        ? `查看 ${count} 条回复 →`
        : `查看全部 ${count} 条回复 →`,
  };
}
