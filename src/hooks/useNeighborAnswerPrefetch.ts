import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { type AnswerDetail, getAnswer } from '@/api/zhihu';
import {
  getNeighborAnswerIds,
  RICH_CONTENT_STALE_TIME,
} from '@/features/rich-content';
import { keepImageUrls } from '@/utils/keepImageUrls';
import { useActiveScreen } from './useActiveScreen';

/** Bodies within ANSWER_PRELOAD_RADIUS are fetched; abandoned preloads are cancelled. */
export function useNeighborAnswerPrefetch(
  answerIds: string[],
  currentPage: number,
  enabled = true,
) {
  const client = useQueryClient();
  const active = useActiveScreen() && enabled;
  const currentId = answerIds[currentPage];
  // 用字符串做依赖：列表刷新但邻居不变时，不重复发请求也不取消在途请求。
  const neighborKey = getNeighborAnswerIds(answerIds, currentPage).join('\n');
  const pending = useRef(new Map<string, Promise<void>>());

  useEffect(() => {
    // A promoted preload must survive until its visible observer updates.
    const neighborIds = neighborKey ? neighborKey.split('\n') : [];
    const retained = new Set(active ? [currentId, ...neighborIds] : []);
    for (const id of pending.current.keys()) {
      if (retained.has(id)) continue;
      const key = ['answer-detail', id];
      const query = client.getQueryCache().find({ queryKey: key, exact: true });
      if (query && !query.isActive()) {
        pending.current.delete(id);
        void client.cancelQueries({ queryKey: key, exact: true });
      }
    }

    if (!active) return;
    for (const id of neighborIds) {
      if (!id || pending.current.has(id)) continue;
      const preload = client.prefetchQuery({
        queryKey: ['answer-detail', id],
        queryFn: async ({ signal }) =>
          keepImageUrls(
            client.getQueryData<AnswerDetail>(['answer-detail', id]),
            await getAnswer(id, undefined, { signal }),
          ),
        staleTime: RICH_CONTENT_STALE_TIME,
        gcTime: 2 * 60 * 1000,
      });
      pending.current.set(id, preload);
      void preload.finally(() => {
        if (pending.current.get(id) === preload) pending.current.delete(id);
      });
    }
  }, [active, currentId, neighborKey, client]);

  useEffect(
    () => () => {
      for (const id of pending.current.keys()) {
        const key = ['answer-detail', id];
        const query = client
          .getQueryCache()
          .find({ queryKey: key, exact: true });
        if (query && !query.isActive())
          void client.cancelQueries({ queryKey: key, exact: true });
      }
      pending.current.clear();
    },
    [client],
  );
}
