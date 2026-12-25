import type { QueryClient } from '@tanstack/react-query';
import type {
  ZhihuCollectionDetailResponse,
  ZhihuCollectionSummary,
} from '@/types/zhihu';

const getKey = (id: string) => ['collection-preview', id] as const;

/** 点开收藏夹时，把列表里已有的名称和描述带过去，进来就是真标题。 */
export function seedCollectionPreview(
  queryClient: QueryClient,
  collection: ZhihuCollectionSummary,
): void {
  queryClient.setQueryData(getKey(String(collection.id)), collection);
}

export function getCollectionPreview(
  queryClient: QueryClient,
  id: string,
): ZhihuCollectionDetailResponse | undefined {
  const collection = queryClient.getQueryData<ZhihuCollectionSummary>(
    getKey(id),
  );
  return collection && { collection, status: 200, message: '' };
}
