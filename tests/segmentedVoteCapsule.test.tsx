import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { voteContent } from '../src/api/zhihu/voters';
import { SegmentedVoteCapsule } from '../src/components/SegmentedVoteCapsule';
import { colors } from '../src/constants/designTokens';

jest.mock('../src/api/zhihu', () => ({
  voteContent: jest.fn(),
  getVoteSuccessMessage: () => '合成结果',
}));
jest.mock('../src/api/zhihu/voters', () =>
  jest.requireMock('../src/api/zhihu'),
);
jest.mock('../src/features/rich-content', () =>
  jest.requireActual('../src/features/rich-content/queryPolicy'),
);
jest.mock('../src/store/useAuthStore', () => ({
  getAuthSessionVersion: () => 1,
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useAnimatedStyle: (callback: () => unknown) => callback(),
  useSharedValue: (value: number) => ({ value }),
  withSequence: (...values: number[]) => values.at(-1),
  withSpring: (value: number) => value,
  withTiming: (value: number) => value,
}));
jest.mock('../src/components/VoteTriangle', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    VoteTriangle: ({
      active,
      direction,
    }: {
      active?: boolean;
      direction: 'up' | 'down';
    }) =>
      react.createElement(native.Text, {
        accessibilityState: { selected: Boolean(active) },
        testID: `vote:${direction}`,
      }),
  };
});
jest.mock('../src/components/Themed', () => {
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  const palette = jest.requireActual<
    typeof import('../src/constants/designTokens')
  >('../src/constants/designTokens').colors.light;
  return {
    Text: native.Text,
    useThemeColor: () => palette.primary,
    useRuntimeThemeColors: () => palette,
  };
});
jest.mock('../src/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('../src/components/BouncyButton', () => {
  const { Pressable } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    // Like the real button, a press ends without waiting for its request.
    BouncyButton: ({
      onPress,
      ...props
    }: React.ComponentProps<typeof Pressable>) => (
      <Pressable
        {...props}
        onPress={(event) => {
          onPress?.(event);
        }}
      />
    ),
  };
});
jest.mock('../src/utils/toast', () => ({ showToast: jest.fn() }));

const clients: QueryClient[] = [];
const previewKey = ['answer-preview-list', 'synthetic-answer', 1] as const;

interface CachedAnswer {
  id: string;
  type: 'answer';
  voteup_count: number;
  relationship: { voting: number };
}

function CachedVoteCapsule() {
  const { data } = useQuery<{ items: CachedAnswer[] }>({
    queryKey: previewKey,
    queryFn: async () => ({ items: [] }),
    enabled: false,
  });
  const answer = data?.items[0];
  if (!answer) return null;
  return (
    <SegmentedVoteCapsule
      id={answer.id}
      count={answer.voteup_count}
      voted={answer.relationship.voting}
    />
  );
}

function createClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  return client;
}

/**
 * 等这一票走完。等待中的状态排在缓存通知后面才清，没清之前再点会被忽略：
 * 先让请求走完，再跟着排一次。放在同一个 act 里，清的时候界面才会一起更新。
 */
function finishVote(settle?: () => void) {
  return act(async () => {
    settle?.();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    await new Promise<void>((resolve) => notifyManager.schedule(resolve));
  });
}

beforeEach(() => jest.mocked(voteContent).mockReset());
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

test('a floating-bar capsule has no visible neutral fill or outline and restores its primary tint when voted', async () => {
  jest
    .mocked(voteContent)
    .mockResolvedValueOnce({ voted: 1, voteCount: 11 })
    .mockResolvedValueOnce({ voted: -1, voteCount: 10 })
    .mockResolvedValueOnce({ voted: 0, voteCount: 10 });
  const host = await render(
    <QueryClientProvider client={createClient()}>
      <SegmentedVoteCapsule id="synthetic-answer" count={10} flatWhenNeutral />
    </QueryClientProvider>,
  );
  const capsule = host.getByRole('button', { name: '反对' }).parent;
  const expectFlat = () => {
    const style = StyleSheet.flatten(capsule?.props.style);
    expect(style?.backgroundColor).toBe('transparent');
    expect(style?.borderColor).toBe('transparent');
    // The outline keeps its width, so voting does not shift the layout.
    expect(style?.borderWidth).toBe(StyleSheet.hairlineWidth);
  };
  const expectTinted = () => {
    expect(capsule).toHaveStyle({
      backgroundColor: `${colors.light.primary}18`,
      borderColor: `${colors.light.primary}33`,
      borderWidth: StyleSheet.hairlineWidth,
    });
  };

  expectFlat();
  await fireEvent.press(host.getAllByRole('button')[0]);
  await finishVote();
  expectTinted();
  await fireEvent.press(host.getByRole('button', { name: '反对' }));
  await finishVote();
  expect(host.getByRole('button', { name: '取消反对' })).toBeSelected();
  expectTinted();
  await fireEvent.press(host.getByRole('button', { name: '取消反对' }));
  await finishVote();
  expectFlat();
});

test('a standalone neutral capsule keeps its fill and outline', async () => {
  const host = await render(
    <QueryClientProvider client={createClient()}>
      <SegmentedVoteCapsule id="synthetic-answer" count={10} />
    </QueryClientProvider>,
  );

  expect(host.getByRole('button', { name: '反对' }).parent).toHaveStyle({
    backgroundColor: 'rgba(0, 0, 0, 0.035)',
    borderColor: colors.light.contentBorder,
    borderWidth: StyleSheet.hairlineWidth,
  });
});

test('downvote response count updates the capsule and its parent without a subscribed content cache', async () => {
  const onVoteChange = jest.fn();
  jest.mocked(voteContent).mockResolvedValueOnce({ voted: -1, voteCount: 6 });
  const host = await render(
    <QueryClientProvider client={createClient()}>
      <SegmentedVoteCapsule
        id="synthetic-answer"
        count={10}
        voted={1}
        onVoteChange={onVoteChange}
      />
    </QueryClientProvider>,
  );
  expect(host.getAllByRole('button')[0]).toBeSelected();
  await fireEvent.press(host.getByRole('button', { name: '反对' }));
  expect(voteContent).toHaveBeenCalledWith(
    'synthetic-answer',
    'answers',
    'down',
  );
  await waitFor(() => {
    expect(host.getByText('6')).toBeTruthy();
    expect(host.getAllByRole('button')[0]).not.toBeSelected();
    expect(host.getByRole('button', { name: '取消反对' })).toBeSelected();
    expect(onVoteChange).toHaveBeenCalledWith(-1, 6);
  });
  expect(onVoteChange).toHaveBeenCalledTimes(1);
  expect(host.getByTestId('vote:up')).toBeTruthy();
});

test.each([
  [10, 9],
  [0, 0],
])(
  'switching from upvote to downvote without a response count changes %d to %d',
  async (initialCount, expectedCount) => {
    const onVoteChange = jest.fn();
    jest.mocked(voteContent).mockResolvedValueOnce({ voted: -1 });
    const host = await render(
      <QueryClientProvider client={createClient()}>
        <SegmentedVoteCapsule
          id="synthetic-answer"
          count={initialCount}
          voted={1}
          onVoteChange={onVoteChange}
        />
      </QueryClientProvider>,
    );
    await fireEvent.press(host.getByRole('button', { name: '反对' }));
    await waitFor(() => {
      expect(host.getByText(String(expectedCount))).toBeTruthy();
      expect(host.getAllByRole('button')[0]).not.toBeSelected();
      expect(host.getByRole('button', { name: '取消反对' })).toBeSelected();
      expect(onVoteChange).toHaveBeenCalledWith(-1, expectedCount);
    });
  },
);

test('canceling downvote without a response count keeps the current upvote count', async () => {
  const onVoteChange = jest.fn();
  jest.mocked(voteContent).mockResolvedValueOnce({ voted: 0 });
  const host = await render(
    <QueryClientProvider client={createClient()}>
      <SegmentedVoteCapsule
        id="synthetic-answer"
        count={10}
        voted={-1}
        onVoteChange={onVoteChange}
      />
    </QueryClientProvider>,
  );
  await fireEvent.press(host.getByRole('button', { name: '取消反对' }));
  expect(voteContent).toHaveBeenCalledWith(
    'synthetic-answer',
    'answers',
    'neutral',
  );
  await waitFor(() => {
    expect(host.getByText('10')).toBeTruthy();
    expect(host.getByRole('button', { name: '反对' })).not.toBeSelected();
    expect(host.getAllByRole('button')[0]).not.toBeSelected();
    expect(onVoteChange).toHaveBeenCalledWith(0, 10);
  });
});

test('a capsule subscribed to the content cache preserves the fallback count after its props update', async () => {
  const client = createClient();
  client.setQueryData(previewKey, {
    items: [
      {
        id: 'synthetic-answer',
        type: 'answer',
        voteup_count: 10,
        relationship: { voting: 1 },
      },
    ],
  });
  jest.mocked(voteContent).mockResolvedValueOnce({ voted: -1 });
  const host = await render(
    <QueryClientProvider client={client}>
      <CachedVoteCapsule />
    </QueryClientProvider>,
  );
  await fireEvent.press(host.getByRole('button', { name: '反对' }));
  await waitFor(() => {
    expect(client.getQueryData(previewKey)).toMatchObject({
      items: [{ voteup_count: 9, relationship: { voting: -1 } }],
    });
    expect(host.getByText('9')).toBeTruthy();
    expect(host.getAllByRole('button')[0]).not.toBeSelected();
    expect(host.getByRole('button', { name: '取消反对' })).toBeSelected();
  });
});

test.each(['10', '1万'])(
  'a string count %s remains unchanged when the downvote response omits its count',
  async (count) => {
    const onVoteChange = jest.fn();
    jest.mocked(voteContent).mockResolvedValueOnce({ voted: -1 });
    const host = await render(
      <QueryClientProvider client={createClient()}>
        <SegmentedVoteCapsule
          id="synthetic-answer"
          count={count}
          voted={1}
          onVoteChange={onVoteChange}
        />
      </QueryClientProvider>,
    );
    await fireEvent.press(host.getByRole('button', { name: '反对' }));
    await waitFor(() => {
      expect(host.getByRole('button', { name: '取消反对' })).toBeSelected();
      expect(host.getAllByRole('button')[0]).not.toBeSelected();
      expect(host.getByText(count)).toBeTruthy();
    });
    expect(onVoteChange).not.toHaveBeenCalled();
  },
);

test('a server count replaces a string count and reaches the external callback', async () => {
  const onVoteChange = jest.fn();
  jest
    .mocked(voteContent)
    .mockResolvedValueOnce({ voted: -1, voteCount: 12500 });
  const host = await render(
    <QueryClientProvider client={createClient()}>
      <SegmentedVoteCapsule
        id="synthetic-answer"
        count="1万"
        onVoteChange={onVoteChange}
      />
    </QueryClientProvider>,
  );
  await fireEvent.press(host.getByRole('button', { name: '反对' }));
  await waitFor(() => {
    // Shown short, like the other counts; the callback gets the exact one.
    expect(host.getByText('1.3万')).toBeTruthy();
    expect(onVoteChange).toHaveBeenCalledWith(-1, 12500);
  });
});

test('a vote shows at once and is taken back when the request fails', async () => {
  let fail: (error: Error) => void = () => {};
  jest.mocked(voteContent).mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject;
    }),
  );
  const onVoteChange = jest.fn();
  const host = await render(
    <QueryClientProvider client={createClient()}>
      <SegmentedVoteCapsule
        id="synthetic-answer"
        count={10}
        flatWhenNeutral
        onVoteChange={onVoteChange}
      />
    </QueryClientProvider>,
  );
  const capsule = host.getByRole('button', { name: '反对' }).parent;
  await fireEvent.press(host.getAllByRole('button')[0]);
  expect(host.getByText('11')).toBeTruthy();
  expect(host.getByTestId('vote:up')).toBeSelected();
  expect(capsule).toHaveStyle({
    backgroundColor: `${colors.light.primary}18`,
  });
  // Assistive technology hears the confirmed state, marked busy.
  expect(host.getAllByRole('button')[0]).toBeBusy();
  expect(host.getAllByRole('button')[0]).not.toBeSelected();

  await act(async () => fail(new Error('合成失败')));
  await waitFor(() => expect(host.getByText('10')).toBeTruthy());
  expect(capsule).toHaveStyle({ backgroundColor: 'transparent' });
  expect(host.getAllByRole('button')[0]).not.toBeBusy();
  expect(onVoteChange).not.toHaveBeenCalled();
});

test('the shown vote survives the reply without counting twice', async () => {
  let reply: (value: { voted: 1 }) => void = () => {};
  jest.mocked(voteContent).mockReturnValueOnce(
    new Promise((resolve) => {
      reply = resolve;
    }),
  );
  const host = await render(
    <QueryClientProvider client={createClient()}>
      <SegmentedVoteCapsule id="synthetic-answer" count={10} />
    </QueryClientProvider>,
  );
  await fireEvent.press(host.getAllByRole('button')[0]);
  expect(host.getByText('11')).toBeTruthy();
  await act(async () => reply({ voted: 1 }));
  expect(host.getByText('11')).toBeTruthy();
  expect(host.getAllByRole('button')[0]).toBeSelected();
});

function holdVote() {
  let settle: (value: { voted: 0 | 1 | -1 } | Error) => void = () => {};
  jest.mocked(voteContent).mockReturnValueOnce(
    new Promise((resolve, reject) => {
      settle = (value) =>
        value instanceof Error ? reject(value) : resolve(value);
    }),
  );
  return (value: { voted: 0 | 1 | -1 } | Error) =>
    finishVote(() => settle(value));
}

test('switching sides moves the mark and the count together', async () => {
  const client = createClient();
  const capsule = (voted: number, count: number) => (
    <QueryClientProvider client={client}>
      <SegmentedVoteCapsule id="synthetic-answer" count={count} voted={voted} />
    </QueryClientProvider>
  );
  const host = await render(capsule(1, 10));
  const settleDown = holdVote();
  await fireEvent.press(host.getAllByRole('button')[1]);
  expect(host.getByTestId('vote:up')).not.toBeSelected();
  expect(host.getByTestId('vote:down')).toBeSelected();
  expect(host.getByText('9')).toBeTruthy();
  // The other arrow waits too, so two requests cannot race.
  await fireEvent.press(host.getAllByRole('button')[0]);
  expect(voteContent).toHaveBeenCalledTimes(1);
  await settleDown({ voted: -1 });
  expect(host.getByText('9')).toBeTruthy();

  const settleUp = holdVote();
  await fireEvent.press(host.getAllByRole('button')[0]);
  expect(host.getByTestId('vote:up')).toBeSelected();
  expect(host.getByTestId('vote:down')).not.toBeSelected();
  expect(host.getByText('10')).toBeTruthy();
  await settleUp({ voted: 1 });
  expect(host.getByText('10')).toBeTruthy();
});

test('a vote that fails after the content changed leaves nothing behind', async () => {
  const client = createClient();
  const capsule = (id: string) => (
    <QueryClientProvider client={client}>
      <SegmentedVoteCapsule id={id} count={10} flatWhenNeutral />
    </QueryClientProvider>
  );
  const host = await render(capsule('answer-a'));
  const outline = host.getByRole('button', { name: '反对' }).parent;
  const settle = holdVote();
  await fireEvent.press(host.getAllByRole('button')[0]);
  await host.rerender(capsule('answer-b'));
  expect(outline).toHaveStyle({ backgroundColor: 'transparent' });
  await settle(new Error('合成失败'));
  await host.rerender(capsule('answer-a'));
  expect(outline).toHaveStyle({ backgroundColor: 'transparent' });
  expect(host.getByText('10')).toBeTruthy();
});

test('new props that already hold the vote do not turn it back', async () => {
  const client = createClient();
  const capsule = (voted: number, count: number) => (
    <QueryClientProvider client={client}>
      <SegmentedVoteCapsule id="synthetic-answer" count={count} voted={voted} />
    </QueryClientProvider>
  );
  const host = await render(capsule(0, 10));
  const settle = holdVote();
  await fireEvent.press(host.getAllByRole('button')[0]);
  await host.rerender(capsule(1, 11));
  expect(host.getByTestId('vote:up')).toBeSelected();
  expect(host.getByText('11')).toBeTruthy();
  await settle({ voted: 1 });
  expect(host.getByTestId('vote:up')).toBeSelected();
});
