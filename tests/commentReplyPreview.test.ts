import type { CommentItem } from '../src/api/zhihu';
import { getCommentReplyPreview } from '../src/utils/commentReplyPreview';

function comment(count: number, loaded: number) {
  return {
    child_comment_count: count,
    child_comments: Array.from({ length: loaded }, (_, index) => ({
      id: `child-${index}`,
    })),
  } as unknown as CommentItem;
}

test('hides the view-all link when every reply is already shown', () => {
  expect(getCommentReplyPreview(comment(1, 1))).toMatchObject({
    replies: [{ id: 'child-0' }],
    hasMore: false,
  });
  expect(getCommentReplyPreview(comment(2, 2)).hasMore).toBe(false);
});

test('shows at most two replies and the link when more exist', () => {
  const preview = getCommentReplyPreview(comment(8, 3));
  expect(preview.replies.map((reply) => reply.id)).toEqual([
    'child-0',
    'child-1',
  ]);
  expect(preview.hasMore).toBe(true);
});

test('keeps the link when replies are counted but not included', () => {
  expect(getCommentReplyPreview(comment(3, 0))).toEqual({
    replies: [],
    hasMore: true,
  });
});
