import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { StyleSheet } from 'react-native';
import {
  followQuestion,
  getQuestion,
  type ZhihuQuestionDetail,
} from '../src/api/zhihu/question';
import { AnswerPreviewQuestionHeader } from '../src/components/AnswerPreviewQuestionHeader';

let mockSessionVersion = 1;
jest.mock('../src/store/useAuthStore', () => ({
  getAuthSessionVersion: () => mockSessionVersion,
  useAuthStore: (selector: (state: { cookies: string }) => unknown) =>
    selector({ cookies: 'synthetic-authentication' }),
}));
jest.mock('../src/api/client', () => ({ hasAuthenticationCookie: () => true }));
jest.mock('../src/api/zhihu/question', () => ({
  getQuestion: jest.fn(),
  followQuestion: jest.fn(),
  unfollowQuestion: jest.fn(),
}));
jest.mock('../src/utils/toast', () => ({ showToast: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('../src/components/Themed', () => {
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Text: native.Text,
    View: native.View,
    useThemeColor: () => '#555555',
    useRuntimeThemeColors: () => ({
      backgroundSecondary: '#eeeeee',
      link: '#123456',
    }),
  };
});
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/ContentActionButton', () => ({
  ContentActionButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/FollowButton', () => ({
  FollowButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/MoreActionsButton', () => ({
  MoreActionsButton: () => null,
}));
jest.mock('../src/components/ShareMenu', () => ({ ShareMenu: () => null }));
jest.mock('../src/components/QueryErrorView', () => ({
  QueryErrorView: () => null,
}));
jest.mock('../src/features/rich-content', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    RICH_CONTENT_BODY_FONT_SIZE: 17,
    RICH_CONTENT_STALE_TIME: 60_000,
    isRichTextNativeAvailable: () => true,
    useSlideTransform: jest.requireActual(
      '../src/features/rich-content/components/collapseMotion',
    ).useSlideTransform,
    CollapseSlideView: jest.requireActual(
      '../src/features/rich-content/components/CollapseSlideView',
    ).CollapseSlideView,
    withTextGaps: jest.requireActual<
      typeof import('../src/features/rich-content/textSpacing')
    >('../src/features/rich-content/textSpacing').withTextGaps,
    ZhihuContent: ({
      content,
      onLayoutReady,
    }: {
      content: string;
      onLayoutReady?: () => void;
    }) => {
      useEffect(() => onLayoutReady?.(), [onLayoutReady]);
      return <Text>{content}</Text>;
    },
  };
});

const question: ZhihuQuestionDetail = {
  id: '7',
  type: 'question',
  title: '合成问题',
  topics: [],
  answer_count: 1,
  follower_count: 4,
  relationship: { is_following: false },
};
const clients: QueryClient[] = [];

function setupClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  clients.push(client);
  return {
    client,
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSessionVersion = 1;
  jest.mocked(getQuestion).mockReset().mockResolvedValue(question);
  jest.mocked(followQuestion).mockReset().mockResolvedValue({});
});

afterEach(() => {
  for (const client of clients) client.clear();
  clients.length = 0;
});

test('shows the fetched rich description immediately and lets the reader collapse and reopen it', async () => {
  const { wrapper } = setupClient();
  const detail = `<p>${'正文包含<strong>格式</strong>和图片，'.repeat(40)}</p>`;
  const request = deferred<ZhihuQuestionDetail>();
  jest.mocked(getQuestion).mockReturnValueOnce(request.promise);
  const host = await render(
    <AnswerPreviewQuestionHeader id="7" title="路由标题" />,
    { wrapper },
  );
  expect(host.getByText('路由标题')).toBeTruthy();
  expect(getQuestion).toHaveBeenCalledWith('7', undefined, {
    signal: expect.any(AbortSignal),
  });
  await act(() =>
    request.resolve({ ...question, detail, excerpt: '问题摘要' }),
  );
  expect(await host.findByText(detail)).toBeTruthy();
  await fireEvent.press(host.getByText('收起问题描述'));
  // The collapsed body is the same body cut after a few lines.
  const body = host.getByTestId('question-detail-body');
  const cut = () => StyleSheet.flatten(body.props.style)?.maxHeight;
  expect(cut()).toBeGreaterThan(0);
  expect(host.getByText(detail)).toBeTruthy();
  await fireEvent.press(host.getByText('展开问题描述'));
  expect(host.getByTestId('question-detail-body')).toBe(body);
  expect(cut()).toBeUndefined();
  expect(getQuestion).toHaveBeenCalledTimes(1);
});

test('question summaries decode entities without exposing hidden content', async () => {
  const { wrapper } = setupClient();
  jest.mocked(getQuestion).mockResolvedValueOnce({
    ...question,
    excerpt: '<p>甲 &amp; 乙<span hidden>隐藏</span></p>',
  });
  const host = await render(
    <AnswerPreviewQuestionHeader id="7" title="路由标题" />,
    { wrapper },
  );
  expect(await host.findByText('甲 & 乙')).toBeVisible();
});

function layoutLines(count: number) {
  return { nativeEvent: { lines: Array.from({ length: count }, () => ({})) } };
}

test('a plain description of at most five lines stays open without a toggle', async () => {
  const { wrapper } = setupClient();
  const detail = '<p>第一段&amp;说明</p><p>第二段</p>';
  jest
    .mocked(getQuestion)
    .mockResolvedValueOnce({ ...question, detail, excerpt: '第一段' });
  const host = await render(
    <AnswerPreviewQuestionHeader id="7" title="路由标题" />,
    { wrapper },
  );
  const probe = await host.findByTestId('question-detail-line-probe', {
    includeHiddenElements: true,
  });
  expect(probe.props.children).toBe('第一段&说明\n第二段');
  // Its length tells before anything is measured.
  expect(host.queryByText('收起问题描述')).toBeNull();

  await fireEvent(probe, 'textLayout', layoutLines(5));
  expect(host.queryByText('收起问题描述')).toBeNull();
  expect(host.queryByText('展开问题描述')).toBeNull();
  expect(host.getByText(detail)).toBeTruthy();

  // A narrower layout that wraps past five lines brings the toggle back.
  await fireEvent(probe, 'textLayout', layoutLines(6));
  expect(host.getByText('收起问题描述')).toBeTruthy();
});

test('a description with an image keeps its toggle regardless of text length', async () => {
  const { wrapper } = setupClient();
  const detail =
    '<p>短</p><figure><img src="https://pic1.zhimg.com/a.jpg"/></figure>';
  jest.mocked(getQuestion).mockResolvedValueOnce({ ...question, detail });
  const host = await render(
    <AnswerPreviewQuestionHeader id="7" title="路由标题" />,
    { wrapper },
  );
  expect(await host.findByText('收起问题描述')).toBeTruthy();
  expect(
    host.queryByTestId('question-detail-line-probe', {
      includeHiddenElements: true,
    }),
  ).toBeNull();
});

test('shows the entire available excerpt when the question has no rich description', async () => {
  const { wrapper } = setupClient();
  const excerpt = '第一行\n第二行\n第三行\n第四行';
  jest.mocked(getQuestion).mockResolvedValueOnce({ ...question, excerpt });
  const host = await render(
    <AnswerPreviewQuestionHeader id="7" title="路由标题" />,
    { wrapper },
  );
  const description = await host.findByText(excerpt);
  expect(description.props.numberOfLines).toBeUndefined();
  expect(host.queryByText('展开问题描述')).toBeNull();
});

test('shares the question page cache for rendering, optimistic follow and settled refetch', async () => {
  const { client, wrapper } = setupClient();
  const questionPageKey = ['question', '7', true, 1];
  client.setQueryData(questionPageKey, question);
  const follow = deferred<unknown>();
  jest.mocked(followQuestion).mockReturnValueOnce(follow.promise);
  const host = await render(
    <AnswerPreviewQuestionHeader id="7" title="路由标题" />,
    { wrapper },
  );
  expect(host.getByText('合成问题')).toBeTruthy();
  expect(getQuestion).not.toHaveBeenCalled();

  await fireEvent.press(host.getByLabelText('关注问题'));
  await waitFor(() =>
    expect(
      client.getQueryData<ZhihuQuestionDetail>(questionPageKey)?.relationship
        ?.is_following,
    ).toBe(true),
  );
  expect(host.getByLabelText('取消关注问题')).toBeTruthy();
  expect(followQuestion).toHaveBeenCalledWith('7');
  jest.mocked(getQuestion).mockResolvedValueOnce({
    ...question,
    follower_count: 5,
    relationship: { is_following: true },
  });
  await act(() => follow.resolve({}));
  await waitFor(() => expect(getQuestion).toHaveBeenCalledTimes(1));
  expect(getQuestion).toHaveBeenCalledWith('7', undefined, {
    signal: expect.any(AbortSignal),
  });

  // A mutation by the question page reaches the mounted preview immediately.
  await act(() => client.setQueryData(questionPageKey, question));
  await waitFor(() => expect(host.getByLabelText('关注问题')).toBeTruthy());
});

test('等问题信息时卡片里不画加载圈，页面自己有一个', async () => {
  const { wrapper } = setupClient();
  const pending = deferred<ZhihuQuestionDetail>();
  jest.mocked(getQuestion).mockReturnValueOnce(pending.promise);
  const host = await render(
    <AnswerPreviewQuestionHeader id="7" title="路由标题" />,
    { wrapper },
  );
  expect(host.getByText('路由标题')).toBeTruthy();
  expect(
    host.container.queryAll((node) => node.type === 'ActivityIndicator'),
  ).toHaveLength(0);
  await act(() => pending.resolve(question));
  await waitFor(() => expect(host.getByText('合成问题')).toBeTruthy());
});

test('a new account cannot reuse the previous account question cache', async () => {
  const { client, wrapper } = setupClient();
  client.setQueryData(['question', '7', true, 1], {
    ...question,
    relationship: { is_following: true },
  });
  const host = await render(
    <AnswerPreviewQuestionHeader id="7" title="路由标题" />,
    { wrapper },
  );
  expect(host.getByLabelText('取消关注问题')).toBeTruthy();
  const nextAccount = deferred<ZhihuQuestionDetail>();
  jest.mocked(getQuestion).mockReturnValueOnce(nextAccount.promise);
  mockSessionVersion = 2;
  await host.rerender(<AnswerPreviewQuestionHeader id="7" title="路由标题" />);
  expect(host.queryByLabelText('取消关注问题')).toBeNull();
  await act(() => nextAccount.resolve(question));
  await waitFor(() => expect(host.getByLabelText('关注问题')).toBeTruthy());
  expect(
    client.getQueryData<ZhihuQuestionDetail>(['question', '7', true, 2]),
  ).toEqual(question);
});
