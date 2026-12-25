import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { type AnswerDetail, getAnswer } from '../src/api/zhihu';
import { useAnswerDetailQuery } from '../src/hooks/useAnswerDetailQuery';
import { keepImageUrls } from '../src/utils/keepImageUrls';

jest.mock('../src/api/client', () => ({ hasAuthenticationCookie: () => true }));
jest.mock('../src/api/zhihu', () => ({ getAnswer: jest.fn() }));
jest.mock('../src/api/zhihu/question', () => ({
  getQuestionAnswers: jest.fn(),
}));
jest.mock('../src/features/rich-content', () => ({
  RICH_CONTENT_STALE_TIME: 300_000,
}));
jest.mock('../src/store/useAuthStore', () => ({
  getAuthSessionVersion: () => 1,
  useAuthStore: (select: (state: { cookies: string }) => unknown) =>
    select({ cookies: '' }),
}));

const image = (host: string, name: string, query = '') =>
  `<img src="https://${host}.zhimg.com/50/v2-${name}_720w.jpg${query}" data-original="https://${host}.zhimg.com/v2-${name}_r.jpg${query}">`;
const shown = { content: `<p>正文</p>${image('picx', 'aa', '?source=1def')}` };

test('an image already on screen keeps its address when the same content arrives again', () => {
  const next = keepImageUrls(shown, {
    id: '1',
    content: `<p>正文</p>${image('pica', 'aa', '?source=2c26')}`,
  });
  expect(next).toEqual({ id: '1', content: shown.content });
});

test('changed text and new images still come through', () => {
  const next = keepImageUrls(shown, {
    content: `<p>改过的正文</p>${image('pica', 'aa')}${image('pic1', 'bb')}`,
  });
  expect(next.content).toBe(
    `<p>改过的正文</p>${image('picx', 'aa', '?source=1def')}${image('pic1', 'bb')}`,
  );
});

test('another size of the image, a signed address and other hosts are left alone', () => {
  const next = {
    content:
      '<img src="https://pica.zhimg.com/80/v2-aa_1440w.jpg"><img src="https://pica.zhimg.com/50/v2-aa_720w.jpg?auth=1&amp;expires=2"><img src="https://example.com/50/v2-aa_720w.jpg">',
  };
  expect(keepImageUrls(shown, next)).toBe(next);
  expect(keepImageUrls(undefined, next)).toBe(next);
});

test('refreshing an answer opened from a list does not replace its body', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  client.setQueryData(['answer-detail', '84'], shown, { updatedAt: 0 });
  jest.mocked(getAnswer).mockResolvedValue({
    id: '84',
    voteup_count: 3,
    content: `<p>正文</p>${image('pica', 'aa', '?source=2c26')}`,
  } as AnswerDetail);
  const { result } = await renderHook(() => useAnswerDetailQuery('84'), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(result.current.data?.voteup_count).toBe(3));
  expect(result.current.data?.content).toBe(shown.content);
  client.clear();
});
