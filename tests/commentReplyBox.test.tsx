import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { getChildCommentsV5 } from '../src/api/zhihu';
import type { CommentItem } from '../src/api/zhihu/comment';
import { CommentReplyBox } from '../src/components/CommentReplyBox';

jest.mock('../src/api/zhihu', () => ({ getChildCommentsV5: jest.fn() }));
const mockLayout = jest.fn();
jest.mock('@shopify/flash-list', () => ({
  useFlashListContext: () => mockContext,
}));
const mockContext = { layout: () => mockLayout() };
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => null,
}));
jest.mock('../src/components/StableAvatar', () => ({
  StableAvatar: () => null,
}));
jest.mock('../src/components/CommentIdentityBadges', () => ({
  CommentIdentityBadges: () => null,
}));
jest.mock('../src/components/CommentContent', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CommentContent: ({ htmlContent }: { htmlContent: string }) => (
      <Text>{htmlContent}</Text>
    ),
  };
});
jest.mock('../src/components/BouncyButton', () => {
  const { Pressable } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return { BouncyButton: Pressable };
});

const person = (name: string) => ({
  member: { id: name, url_token: name, name, avatar_url: '' },
});
const reply = (id: string, to?: string): CommentItem => ({
  id,
  type: 'comment',
  content: `合成回复${id}`,
  created_time: 1,
  author: person(`作者${id}`),
  reply_to_author: to ? person(to) : null,
  child_comments: [],
  child_comment_count: 0,
});
const parent = (count: number, preview: string[]): CommentItem => ({
  ...reply('root'),
  child_comment_count: count,
  child_comments: preview.map((id) => reply(id)),
});
const page = (ids: string[], next = '') => ({
  data: ids.map((id) => reply(id, id === '3' ? '作者1' : undefined)),
  paging: { is_end: !next, is_start: true, next, previous: '' },
});

const handlers = {
  onPressProfile: jest.fn(),
  onPressReplies: jest.fn(),
  onToggleExpanded: jest.fn(),
};

function show(element: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const wrap = (child: ReactElement) => (
    <QueryClientProvider client={client}>{child}</QueryClientProvider>
  );
  return render(wrap(element)).then((host) => ({
    ...host,
    update: (next: ReactElement) => host.rerender(wrap(next)),
  }));
}

beforeEach(() => jest.clearAllMocks());

test('collapsed: asks to expand and loads nothing', async () => {
  const item = parent(5, ['1', '2']);
  const host = await show(
    <CommentReplyBox item={item} contentWidth={300} {...handlers} />,
  );
  await fireEvent.press(host.getByText('查看全部 5 条回复'));
  expect(handlers.onToggleExpanded).toHaveBeenCalledWith(item);
  expect(handlers.onPressReplies).not.toHaveBeenCalled();
  expect(getChildCommentsV5).not.toHaveBeenCalled();
});

test('expanded: keeps the preview while loading, then lists every reply with whom it answers', async () => {
  let finish: (value: unknown) => void = () => {};
  jest.mocked(getChildCommentsV5).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve as typeof finish;
    }) as ReturnType<typeof getChildCommentsV5>,
  );
  const item = parent(3, ['1', '2']);
  const host = await show(
    <CommentReplyBox item={item} contentWidth={300} expanded {...handlers} />,
  );
  expect(host.getByText('合成回复1')).toBeTruthy();
  // 和收起时一样，只是还在等：不插入提示文字，也不先换成「收起」。
  expect(host.getByText('查看全部 3 条回复')).toBeTruthy();
  expect(host.getByLabelText('正在加载回复')).toBeTruthy();
  expect(host.queryByText('收起')).toBeNull();

  mockLayout.mockClear();
  finish(page(['1', '2', '3']));
  await waitFor(() => expect(host.getByText('合成回复3')).toBeTruthy());
  // The list has to move the comments below as soon as the box grows.
  expect(mockLayout).toHaveBeenCalled();
  // Once as the author of the first reply, once as whom the third one answers.
  expect(host.getAllByText('作者1')).toHaveLength(2);
  expect(host.queryByLabelText('正在加载回复')).toBeNull();

  // Only the two actions at the bottom respond, not the replies themselves.
  await fireEvent.press(host.getByText('合成回复3'));
  expect(handlers.onPressReplies).not.toHaveBeenCalled();
  await fireEvent.press(host.getByText('收起'));
  expect(handlers.onToggleExpanded).toHaveBeenCalledWith(item);
  await fireEvent.press(host.getByText('去回复页 →'));
  expect(handlers.onPressReplies).toHaveBeenCalledWith(item);
});

test('expanded: shows at most one page and sends the rest to the reply page', async () => {
  const ids = Array.from({ length: 20 }, (_, index) => String(index + 1));
  jest
    .mocked(getChildCommentsV5)
    .mockResolvedValue(
      page(ids, 'https://api.zhihu.com/x?offset=20') as Awaited<
        ReturnType<typeof getChildCommentsV5>
      >,
    );
  const host = await show(
    <CommentReplyBox
      item={parent(48, ['1'])}
      contentWidth={300}
      expanded
      {...handlers}
    />,
  );
  await waitFor(() => expect(host.getByText('合成回复20')).toBeTruthy());
  expect(host.getByText('查看全部 48 条回复 →')).toBeTruthy();
  expect(getChildCommentsV5).toHaveBeenCalledTimes(1);
});

test('expanded: a failed load can be retried and keeps the preview', async () => {
  jest
    .mocked(getChildCommentsV5)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(
      page(['1', '2', '3']) as Awaited<ReturnType<typeof getChildCommentsV5>>,
    );
  const host = await show(
    <CommentReplyBox
      item={parent(3, ['1', '2'])}
      contentWidth={300}
      expanded
      {...handlers}
    />,
  );
  await fireEvent.press(await host.findByText('加载失败，点这里重试'));
  await waitFor(() => expect(host.getByText('合成回复3')).toBeTruthy());
});

test('opens the reply page when it cannot expand or everything is already visible', async () => {
  const item = parent(5, ['1', '2']);
  const host = await show(
    <CommentReplyBox
      item={item}
      contentWidth={300}
      onPressProfile={handlers.onPressProfile}
      onPressReplies={handlers.onPressReplies}
    />,
  );
  await fireEvent.press(host.getByText('查看全部 5 条回复 →'));
  expect(handlers.onPressReplies).toHaveBeenCalledTimes(1);

  await host.update(
    <CommentReplyBox
      item={parent(1, ['1'])}
      contentWidth={300}
      {...handlers}
    />,
  );
  await fireEvent.press(host.getByText('合成回复1'));
  expect(handlers.onPressReplies).toHaveBeenCalledTimes(2);
  expect(handlers.onToggleExpanded).not.toHaveBeenCalled();
});
