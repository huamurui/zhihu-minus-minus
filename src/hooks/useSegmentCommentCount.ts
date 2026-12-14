import { skipToken, useQuery } from '@tanstack/react-query';
import { getSegmentCommentCount } from '@/api/zhihu/answer';
import type { AnswerSegmentCommentTarget } from '@/api/zhihu/comment';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';

export function getSegmentCommentCountKey(
  target: AnswerSegmentCommentTarget | null,
  sessionVersion: number,
) {
  return [
    'segment-comment-count',
    sessionVersion,
    target?.answerId,
    target?.segmentIds.join(','),
  ] as const;
}

export function useSegmentCommentCount(
  target: AnswerSegmentCommentTarget | null,
  visible: boolean,
): number | undefined {
  const sessionVersion = useAuthStore(() => getAuthSessionVersion());
  const query = useQuery({
    queryKey: getSegmentCommentCountKey(target, sessionVersion),
    queryFn: target
      ? async () => {
          if (sessionVersion !== getAuthSessionVersion())
            throw new Error('登录会话已变化');
          const count = await getSegmentCommentCount(
            target.answerId,
            target.segmentIds.join(','),
          );
          if (sessionVersion !== getAuthSessionVersion())
            throw new Error('登录会话已变化');
          // 接口未返回总数时，用 null 缓存这次成功请求。
          return count ?? null;
        }
      : skipToken,
    enabled: visible && target !== null,
    staleTime: 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return query.isError ? undefined : (query.data ?? undefined);
}
