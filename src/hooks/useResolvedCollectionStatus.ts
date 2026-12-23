import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { hasAuthenticationCookie } from '@/api/client';
import { getAllContentCollectionStatus } from '@/api/zhihu/collection';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { useCollectionStore } from '@/store/useCollectionStore';

/**
 * 列表没带收藏状态时，给正在读的这条查一次，结果写进共用的状态，页面上的星标一起更新。
 * 不给列表里每张卡片都查，请求太多。
 */
export function useResolvedCollectionStatus(
  id: string,
  type: 'answer' | 'article',
  enabled: boolean,
): void {
  const authenticated = useAuthStore((state) =>
    hasAuthenticationCookie(state.cookies),
  );
  const unknown = useCollectionStore(
    (state) => state.collectedStatusMap[id] === undefined,
  );
  const setCollectedStatus = useCollectionStore(
    (state) => state.setCollectedStatus,
  );
  const { data } = useQuery({
    queryKey: [`${type}-collection-status`, id],
    queryFn: async () => {
      const session = getAuthSessionVersion();
      const status = await getAllContentCollectionStatus(id, type);
      if (session !== getAuthSessionVersion())
        throw new Error('登录状态已改变');
      return status;
    },
    enabled: enabled && authenticated && unknown && Boolean(id),
    staleTime: 60 * 1000,
  });
  const collected = data?.data.some((folder) => folder.is_favorited);
  useEffect(() => {
    if (enabled && unknown && collected !== undefined)
      setCollectedStatus(id, collected);
  }, [collected, enabled, id, setCollectedStatus, unknown]);
}
