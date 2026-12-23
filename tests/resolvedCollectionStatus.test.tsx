import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { getAllContentCollectionStatus } from '../src/api/zhihu/collection';
import { useResolvedCollectionStatus } from '../src/hooks/useResolvedCollectionStatus';
import { useCollectionStore } from '../src/store/useCollectionStore';

let mockLoggedIn = true;
jest.mock('../src/api/client', () => ({
  hasAuthenticationCookie: () => mockLoggedIn,
}));
jest.mock('../src/api/zhihu/collection', () => ({
  getAllContentCollectionStatus: jest.fn(),
}));
jest.mock('../src/store/useAuthStore', () => ({
  getAuthSessionVersion: () => 1,
  useAuthStore: (selector: (state: { cookies: string }) => unknown) =>
    selector({ cookies: 'synthetic' }),
}));

const status = jest.mocked(getAllContentCollectionStatus);
const show = (id: string, enabled = true) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return renderHook(() => useResolvedCollectionStatus(id, 'answer', enabled), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
};
const known = () => useCollectionStore.getState().collectedStatusMap;

beforeEach(() => {
  jest.clearAllMocks();
  mockLoggedIn = true;
  useCollectionStore.setState({ collectedStatusMap: {} });
  status.mockResolvedValue({
    data: [{ is_favorited: false }, { is_favorited: true }],
  } as Awaited<ReturnType<typeof getAllContentCollectionStatus>>);
});

test('不知道收没收藏时查一次，结果写进共用的状态', async () => {
  await show('1');
  await waitFor(() => expect(known()['1']).toBe(true));
  expect(status).toHaveBeenCalledTimes(1);
  expect(status).toHaveBeenCalledWith('1', 'answer');
});

test('已经知道、列表带了状态或没登录，都不发请求', async () => {
  useCollectionStore.getState().setCollectedStatus('1', false);
  await show('1');
  await show('2', false);
  mockLoggedIn = false;
  await show('3');
  expect(status).not.toHaveBeenCalled();
  expect(known()).toEqual({ '1': false });
});
