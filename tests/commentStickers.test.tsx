import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import axios from 'axios';
import type { PropsWithChildren } from 'react';
import { type CommentItem, getCommentStickers } from '../src/api/zhihu/comment';
import { COMMENT_STICKERS } from '../src/constants/commentStickers';
import { useCommentStickers } from '../src/hooks/useCommentQueries';
import { parseCommentContent } from '../src/utils/commentContent';
import { getCommentImageUrl } from '../src/utils/zhihuContent';

jest.mock('axios');
jest.mock('../src/api/client', () => ({ __esModule: true, default: {} }));
jest.mock('../src/api/zhihu', () => ({
  getCommentStickers: jest.requireActual('../src/api/zhihu/comment')
    .getCommentStickers,
}));

const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/epXXl8AAAAASUVORK5CYII=';
const catalogue = {
  data: {
    data: {
      stickers: [
        { placeholder: '[测试]', static_image_url: png },
        {
          placeholder: '[合成]',
          static_image_url: '//pic1.zhimg.com/synthetic.png',
        },
        {
          placeholder: '[脚本]',
          static_image_url: 'data:image/svg+xml,<svg />',
        },
        {
          placeholder: '[损坏]',
          static_image_url: 'data:image/png;base64,aaaa',
        },
        {
          placeholder: '[过大]',
          static_image_url: `data:image/png;base64,iVBORw0KGgo${'A'.repeat(256 * 1024)}`,
        },
        {
          placeholder: '[外部]',
          static_image_url: 'https://outside.example/picture.png',
        },
        null,
      ],
    },
  },
};
const comment = (
  content: string,
  child_comments: CommentItem[] = [],
): CommentItem => ({
  id: 'sample',
  type: 'comment',
  content,
  child_comments,
  child_comment_count: child_comments.length,
  created_time: 0,
  author: {
    member: { id: 'test', name: '合成账号', avatar_url: '', url_token: 'test' },
  },
});

beforeEach(() => jest.clearAllMocks());

test('normalizes only official raster data and CDN links from the public sticker catalogue', async () => {
  jest.mocked(axios.get).mockResolvedValue(catalogue);
  expect(await getCommentStickers()).toEqual({
    ...COMMENT_STICKERS,
    '[测试]': png,
    '[合成]': 'https://pic1.zhimg.com/synthetic.png',
  });
  expect(axios.get).toHaveBeenCalledWith(
    'https://www.zhihu.com/api/v4/sticker-groups/1114161698310770688',
    expect.objectContaining({ withCredentials: false }),
  );
});

test('every built-in sticker can be found in a comment and shown', () => {
  expect(Object.keys(COMMENT_STICKERS)).toContain('[doge]');
  // Each one is a label the parser finds and an address images may come from.
  for (const [label, url] of Object.entries(COMMENT_STICKERS)) {
    expect(parseCommentContent(`好${label}`)[1]).toMatchObject({
      kind: 'placeholder',
      text: label,
    });
    expect(getCommentImageUrl(url)).toBe(url);
  }
});

test('a built-in picture stays when the catalogue names it too', async () => {
  jest.mocked(axios.get).mockResolvedValue({
    data: {
      data: { stickers: [{ placeholder: '[doge]', static_image_url: png }] },
    },
  });
  expect((await getCommentStickers())['[doge]']).toBe(
    COMMENT_STICKERS['[doge]'],
  );
});

test('built-in stickers show at once, without a request', async () => {
  const client = new QueryClient();
  const host = await renderHook(
    () => useCommentStickers([comment('好[doge]', [comment('[捂脸]')])]),
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  expect(host.result.current['[doge]']).toBe(COMMENT_STICKERS['[doge]']);
  expect(axios.get).not.toHaveBeenCalled();
  await host.unmount();
  client.clear();
});

test('root previews and reply details share the same lazy catalogue query', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  jest.mocked(axios.get).mockResolvedValue(catalogue);
  const plain = comment(
    '纯文本 <a class="comment_img" href="https://pic1.zhimg.com/x.jpg">[图片]</a>',
  );
  const host = await renderHook(
    ({ child, parent }: { child?: CommentItem; parent?: CommentItem }) => ({
      root: useCommentStickers([comment(plain.content, child ? [child] : [])]),
      reply: useCommentStickers([], parent),
    }),
    { initialProps: {}, wrapper },
  );
  expect(axios.get).not.toHaveBeenCalled();
  const withSticker = comment('合成楼中楼&lbrack;测试&rbrack;');
  await host.rerender({ child: withSticker, parent: withSticker });
  await waitFor(() => expect(host.result.current.root['[测试]']).toBe(png));
  expect(host.result.current.reply).toBe(host.result.current.root);
  expect(axios.get).toHaveBeenCalledTimes(1);
  await host.unmount();
  const next = await renderHook(() => useCommentStickers([withSticker]), {
    wrapper,
  });
  expect(next.result.current['[测试]']).toBe(png);
  expect(axios.get).toHaveBeenCalledTimes(1);
  await next.unmount();
  client.clear();
});
