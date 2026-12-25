import { act, fireEvent, render } from '@testing-library/react-native';
import type React from 'react';
import { Profiler } from 'react';
import { Platform } from 'react-native';
import { type FeedItem, voteContent } from '../src/api/zhihu';
import type { CollectionButton } from '../src/components/CollectionButton';
import { CreationCard } from '../src/components/CreationCard';
import { FeedCard } from '../src/components/FeedCard';
import type { VoteAction } from '../src/components/LikeButton';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { seedAnswerPreviewEntry } from '../src/utils/answerPreviewEntry';
import type {
  AnswerReadingContext,
  AnswerReadingRouteParams,
} from '../src/utils/answerReadingContext';
import { updateContentInteractionCaches } from '../src/utils/contentCache';
import { getContentDetailPreviewKey } from '../src/utils/contentDetailPreview';
import { toUserCreationFeedItem } from '../src/utils/userCreations';

interface MenuProps {
  visible: boolean;
  type: string;
  data: {
    id: string | number;
    questionId?: string | number;
    isCollected?: boolean;
  };
  additionalOptions?: Array<{ key: string; onPress: () => unknown }>;
}

let mockShareMenuProps: MenuProps;
const mockShareMenuRender = jest.fn();
const mockUseContentActions = jest.fn();
const mockCopy = jest.fn();
const mockPush = jest.fn();
const mockTransitionTitle = jest.fn(
  (_ref: unknown, _id: string, _text: string, open: () => void) => open(),
);
const mockSetQueryData = jest.fn();
let mockSessionVersion = 1;
let mockCookies: string | null = 'synthetic-session';
const mockCollectionButton = jest.fn(
  (_props: React.ComponentProps<typeof CollectionButton>) => {},
);

jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  const react = jest.requireActual('react');
  const View = react.forwardRef((props: object, ref: React.Ref<unknown>) => {
    react.useImperativeHandle(ref, () => ({
      measureInWindow: (callback: (...frame: number[]) => void) =>
        callback(0, 0, 320, 160),
    }));
    return react.createElement(native.View, props);
  });
  return new Proxy(native, {
    get: (target, key) => (key === 'View' ? View : target[key]),
  });
});
jest.mock('../src/api/zhihu', () => ({
  ...jest.requireActual('../src/api/zhihu/contentCollection'),
  voteContent: jest.fn(),
  getVoteSuccessMessage: () => '合成成功',
  getContentVoteCount: () => 0,
  getContentVoteState: () => 0,
}));
jest.mock('../src/api/client', () => ({ hasAuthenticationCookie: () => true }));
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ setQueryData: mockSetQueryData }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../src/features/adaptive-layout/TitleTransition', () => ({
  ...jest.requireActual('../src/features/adaptive-layout/TitleTransition'),
  useTitleTransition: () => mockTransitionTitle,
}));
jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('../src/components/CollectionButton', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CollectionButton: (
      props: React.ComponentProps<typeof CollectionButton>,
    ) => {
      mockCollectionButton(props);
      return react.createElement(native.Pressable, {
        accessibilityRole: 'button',
        accessibilityLabel: '收藏',
        testID: `collection:${props.type}:${props.id}`,
      });
    },
  };
});
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: jest.requireActual('react-native').View,
    Image: jest.requireActual('react-native').Image,
  },
  SharedTransition: { duration: () => ({}) },
}));
jest.mock('../src/store/useAuthStore', () => ({
  getAuthSessionVersion: () => mockSessionVersion,
  useAuthStore: (selector: (state: { cookies: string | null }) => unknown) =>
    selector({ cookies: mockCookies }),
}));
jest.mock('../src/store/useCollectionStore', () => ({
  useCollectionStore: (selector: (state: object) => unknown) =>
    selector({ collectedStatusMap: {}, collectedCountOffsetMap: {} }),
}));
jest.mock('../src/hooks/useContentActions', () => ({
  useContentActions: (options: unknown) => {
    mockUseContentActions(options);
    return {
      actions: [
        {
          key: 'copy-link',
          label: '复制链接',
          icon: 'link',
          onPress: mockCopy,
        },
      ],
    };
  },
}));
jest.mock('../src/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('../src/components/Themed', () => {
  const native = jest.requireActual('react-native');
  return {
    Text: native.Text,
    View: native.View,
    useThemeColor: () => '#123456',
    useRuntimeThemeColors: () => ({
      backgroundSecondary: '#123456',
      border: '#123456',
    }),
  };
});
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/FeedCardPreview', () => ({
  FeedCardPreview: () => null,
}));
jest.mock('../src/components/ShareMenu', () => ({
  ShareMenu: (props: MenuProps) => {
    mockShareMenuRender();
    mockShareMenuProps = props;
    return props.visible
      ? jest
          .requireActual('react')
          .createElement(
            jest.requireActual('react-native').Text,
            null,
            `更多:${props.data.id}`,
          )
      : null;
  },
}));
jest.mock('../src/features/rich-content', () => ({
  ZhihuContent: () => null,
  LinkCard: ({ url }: { url: string }) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').Text, null, url),
}));
jest.mock('expo-linear-gradient', () => ({
  LinearGradient: jest.requireActual('react-native').View,
}));
jest.mock('../src/components/LikeButton', () => ({
  LikeButton: ({
    count,
    voted,
    voteAction,
  }: {
    count: number;
    voted: number;
    voteAction?: VoteAction;
  }) =>
    jest.requireActual('react').createElement(
      jest.requireActual('react-native').Text,
      {
        onPress:
          voteAction &&
          (() => {
            voteAction.onPress();
          }),
        accessibilityState: { busy: voteAction?.pending },
      },
      `vote:${voted}/${count}`,
    ),
}));
jest.mock('../src/components/CustomContextMenu', () => ({
  CustomContextMenu: ({
    options,
  }: {
    options: Array<{ key: string; title: string; onPress: () => void }>;
  }) =>
    options.map((option) =>
      jest.requireActual('react').createElement(
        jest.requireActual('react-native').Pressable,
        {
          key: option.key,
          onPress: () => {
            void option.onPress();
          },
        },
        jest
          .requireActual('react')
          .createElement(
            jest.requireActual('react-native').Text,
            null,
            option.title,
          ),
      ),
    ),
}));
jest.mock('../src/utils/contentCache', () => ({
  seedRichContentFromFeedItem: jest.fn(),
  updateContentInteractionCaches: jest.fn(),
}));
jest.mock('../src/utils/answerPreviewEntry', () => ({
  seedAnswerPreviewEntry: jest.fn(),
}));
jest.mock('../src/utils/haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../src/utils/toast', () => ({ showToast: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSessionVersion = 1;
  mockCookies = 'synthetic-session';
  useSettingsStore.setState({
    imageLoadingMode: 'auto',
    performanceMode: false,
  });
});

const baseItem: FeedItem = {
  id: 'original',
  type: 'answers',
  title: '合成原卡片',
  excerpt: '',
  author: { id: 'author', name: '合成作者', avatar: '' },
  image: null,
  voteCount: 10,
  commentCount: 0,
  voted: 0,
};

test('feed excerpts decode text without losing HTML or pin link cards', async () => {
  const url = 'https://example.test/story';
  const item = {
    ...baseItem,
    excerpt: `<p>甲<em>乙</em> &amp; 丙</p><a data-draft-type="link-card" href="${url}"></a>`,
  };
  const host = await render(<FeedCard item={item} />);
  expect(host.getByText('甲乙 & 丙')).toBeVisible();
  expect(host.getByText(url)).toBeVisible();
  await host.rerender(
    <FeedCard
      item={{
        ...baseItem,
        type: 'pins',
        content: [
          { type: 'text', content: '<p>想法 &amp; 文字</p>' },
          { type: 'text', own_text: '<p>另一段 &amp; 文字</p>' },
          { type: 'link_card', url },
        ],
      }}
    />,
  );
  expect(host.getByText('想法 & 文字 另一段 & 文字')).toBeVisible();
  expect(host.getByText(url)).toBeVisible();
});

test('a pin card updates when only its own text segments change', async () => {
  const pin = (...texts: string[]): FeedItem => ({
    ...baseItem,
    type: 'pins',
    content: texts.map((own_text) => ({ type: 'text', own_text })),
  });
  const host = await render(<FeedCard item={pin('甲', '乙丙')} />);
  expect(host.getByText('甲 乙丙')).toBeVisible();
  await host.rerender(<FeedCard item={pin('甲乙', '丙')} />);
  expect(host.getByText('甲乙 丙')).toBeVisible();
});

test('performance mode decodes excerpts that contain only entities', async () => {
  useSettingsStore.setState({ performanceMode: true });
  const host = await render(
    <FeedCard item={{ ...baseItem, excerpt: '甲 &amp; 乙' }} tab="recommend" />,
  );
  expect(host.getByText('甲 & 乙')).toBeVisible();
});

test('member creations decode before truncation and display literal tags exactly once', async () => {
  const item = toUserCreationFeedItem(
    {
      target: {
        id: 'a',
        type: 'answer',
        excerpt: `<p>&lt;em&gt; &amp; ${'字'.repeat(150)}</p>`,
      },
    },
    {
      type: 'people',
      name: '作者',
      id: 'author',
      url_token: 'author',
      avatar_url: '',
    },
  );
  if (!item) throw new Error('Missing creation');
  const host = await render(<FeedCard item={item} />);
  expect(host.getByText(`<em> & ${'字'.repeat(143)}`)).toBeVisible();
});

test('creation cards truncate visible text after decoding entities', async () => {
  const item = {
    id: 'pin',
    content: [{ type: 'text', content: `<p>${'字'.repeat(98)}&amp;甲乙</p>` }],
  };
  const host = await render(<CreationCard item={item} type="pin" />);
  expect(host.getByText(`${'字'.repeat(98)}&甲`)).toBeVisible();
});

test.each([
  ['链接标题', '链接标题'],
  ['', '查看回答'],
])(
  'performance mode renders a link excerpt as text (%s)',
  async (label, expected) => {
    const url = 'https://example.test/article';
    const item = {
      ...baseItem,
      excerpt: `<a data-draft-type="link-card" href="${url}">${label}</a>`,
    };
    useSettingsStore.setState({ performanceMode: true });
    const host = await render(<FeedCard item={item} tab="recommend" />);
    expect(host.queryByText(url)).toBeNull();
    expect(host.getByText(expected)).toBeVisible();

    await act(() => useSettingsStore.setState({ performanceMode: false }));
    expect(host.getByText(url)).toBeVisible();
  },
);

test.each(['recommend', 'following'])(
  'performance mode preserves reading and actions in the %s feed',
  async (tab) => {
    useSettingsStore.setState({ performanceMode: true });
    const item = {
      ...baseItem,
      image: 'https://example.test/preview.png',
      questionId: 'question',
      favlistsCount: 3,
      isCollected: true,
      commentCount: 4,
    };
    const host = await render(<FeedCard item={item} tab={tab} />);
    const stopPropagation = jest.fn();
    const tap = { stopPropagation };
    expect(
      host.container.queryAll((node) => node.type === 'Image'),
    ).toHaveLength(0);
    await fireEvent.press(host.getByText('查看回答'));
    expect(mockPush).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: '/answer/[id]' }),
    );
    await fireEvent.press(host.getByText('合成原卡片'), tap);
    expect(mockPush).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: '/question/[id]' }),
    );
    await fireEvent.press(host.getByText('合成作者'), tap);
    expect(mockPush).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: '/user/[id]' }),
    );
    await fireEvent.press(host.getByRole('button', { name: '评论' }), tap);
    expect(mockPush).toHaveBeenLastCalledWith(
      '/comments/original?type=answer&count=4',
    );
    expect(mockCollectionButton).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: 'original',
        type: 'answer',
        isCollected: true,
        count: 3,
        variant: 'text',
      }),
    );
    await fireEvent(host.getByText('合成原卡片'), 'longPress', tap);
    expect(host.getByText('复制链接')).toBeVisible();
    await host.rerender(
      <FeedCard
        item={{ ...item, id: 'next', title: '新条目', excerpt: '新摘要' }}
        tab={tab}
      />,
    );
    expect(host.queryByText('复制链接')).toBeNull();
    await fireEvent.press(host.getByRole('button', { name: '更多操作' }), tap);
    expect(host.getByText('更多:next')).toBeVisible();
    await host.rerender(
      <FeedCard
        item={{ ...item, id: 'last', voted: 1, voteCount: 11 }}
        tab={tab}
      />,
    );
    expect(host.queryByText('更多:last')).toBeNull();
    let finishVote = () => {};
    jest.mocked(voteContent).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishVote = () => resolve({ voted: 0, voteCount: 10 });
        }),
    );
    await fireEvent.press(host.getByText('已赞同 11'), tap);
    const busyButton = host.getByRole('button', { name: '取消赞同' });
    expect(busyButton).toBeDisabled();
    await fireEvent.press(busyButton, tap);
    expect(voteContent).toHaveBeenCalledTimes(1);
    await act(() => finishVote());
    expect(voteContent).toHaveBeenLastCalledWith('last', 'answers', 'neutral');
    expect(host.getByText('赞同 10')).toBeVisible();
    expect(stopPropagation).toHaveBeenCalledTimes(7);
    expect(mockPush).toHaveBeenCalledTimes(4);
    await act(() => useSettingsStore.setState({ performanceMode: false }));
    expect(
      host.container.queryAll((node) => node.type === 'Image').length,
    ).toBeGreaterThan(0);
  },
);

test('article preview follows a recycled card identity and session', async () => {
  const item: FeedItem = {
    ...baseItem,
    type: 'articles',
    author: {
      id: 'author',
      name: '合成作者',
      avatar: 'https://example.test/a.jpg',
    },
  };
  const host = await render(<FeedCard item={item} />);
  await fireEvent.press(host.getByText('合成原卡片'));
  expect(mockSetQueryData).toHaveBeenCalledWith(
    ['content-detail-preview', 1, 'article', 'original'],
    expect.objectContaining({
      id: 'original',
      title: '合成原卡片',
      author: expect.objectContaining({
        id: 'author',
        avatarUrl: item.author.avatar,
      }),
    }),
  );
  mockSessionVersion = 2;
  await host.rerender(<FeedCard item={{ ...item, id: 'next' }} />);
  await fireEvent.press(host.getByText('合成原卡片'));
  expect(mockSetQueryData).toHaveBeenLastCalledWith(
    ['content-detail-preview', 2, 'article', 'next'],
    expect.objectContaining({ id: 'next' }),
  );
});

test.each([false, true])(
  'a pending vote survives mode changes (starts lightweight %s) and cannot update a new account',
  async (textOnly) => {
    useSettingsStore.setState({ performanceMode: textOnly });
    let finishVote = () => {};
    jest.mocked(voteContent).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishVote = () => resolve({ voted: 1, voteCount: 11 });
        }),
    );
    const host = await render(<FeedCard item={baseItem} tab="recommend" />);
    const label = (light: boolean) => (light ? '赞同 10' : 'vote:0/10');
    await fireEvent.press(host.getByText(label(textOnly)));
    await act(() => useSettingsStore.setState({ performanceMode: !textOnly }));
    // The text row already shows the vote it waits for.
    await fireEvent.press(
      host.getByText(textOnly ? label(false) : '已赞同 11'),
    );
    await fireEvent(host.getByText('合成原卡片'), 'longPress');
    await fireEvent.press(host.getByText('赞同'));
    expect(voteContent).toHaveBeenCalledTimes(1);
    mockSessionVersion++;
    await host.rerender(
      <FeedCard
        item={{ ...baseItem, title: '新会话的回答' }}
        tab="recommend"
      />,
    );
    expect(host.queryByText('复制链接')).toBeNull();
    await act(() => finishVote());
    expect(updateContentInteractionCaches).not.toHaveBeenCalled();
    expect(host.getByText(label(!textOnly))).toBeTruthy();
    jest.mocked(voteContent).mockResolvedValueOnce({ voted: 1, voteCount: 15 });
    await fireEvent.press(host.getByText(label(!textOnly)));
    expect(voteContent).toHaveBeenCalledTimes(2);
    expect(host.getByText(!textOnly ? '已赞同 15' : 'vote:1/15')).toBeTruthy();
  },
);

test('creation-card pin preview uses the same normalized key when opened', async () => {
  const item = {
    id: ' 123 ',
    author: {
      id: 'author',
      name: '合成作者',
      avatar_url: 'https://example.test/a.jpg',
    },
  };
  const host = await render(<CreationCard item={item} type="pin" />);
  await fireEvent.press(host.getByText('发布了想法'));
  expect(mockSetQueryData).toHaveBeenCalledWith(
    getContentDetailPreviewKey('pin', item.id, 1),
    expect.objectContaining({
      id: '123',
      author: expect.objectContaining({ id: 'author', name: '合成作者' }),
    }),
  );
});

test('recycled feed images switch sources without replaying the Android fade', async () => {
  const first = {
    ...baseItem,
    author: { ...baseItem.author, avatar: 'https://example.test/a.jpg' },
    image: 'https://example.test/first.jpg',
  };
  const host = await render(<FeedCard item={first} />);
  const images = () => host.container.queryAll((node) => node.type === 'Image');
  expect(images().map((image) => image.props.fadeDuration)).toEqual([0, 0]);
  expect(images().map((image) => image.props.source?.uri)).toEqual([
    first.author.avatar,
    first.image,
  ]);

  const second = {
    ...first,
    id: 'next',
    author: { ...first.author, avatar: 'https://example.test/b.jpg' },
    image: 'https://example.test/second.jpg',
  };
  await host.rerender(<FeedCard item={second} />);
  expect(images().map((image) => image.props.source?.uri)).toEqual([
    second.author.avatar,
    second.image,
  ]);
  expect(images().map((image) => image.props.fadeDuration)).toEqual([0, 0]);
});

test('manual image loading reveals only the selected thumbnail when feed cells are recycled', async () => {
  useSettingsStore.setState({ imageLoadingMode: 'manual' });
  const first = {
    ...baseItem,
    author: { ...baseItem.author, avatar: 'https://example.test/avatar.jpg' },
    image: 'https://example.test/first.jpg',
  };
  const host = await render(<FeedCard item={first} />);
  const sources = () =>
    host.container
      .queryAll((node) => node.type === 'Image')
      .map((node) => node.props.source?.uri);
  expect(sources()).toEqual([first.author.avatar]);
  await fireEvent.press(host.getByLabelText('加载缩略图'));
  expect(sources()).toEqual([first.author.avatar, first.image]);
  expect(mockPush).not.toHaveBeenCalled();

  await host.rerender(<FeedCard item={{ ...first, id: 'next' }} />);
  expect(sources()).toEqual([first.author.avatar]);
  expect(host.getByLabelText('加载缩略图')).toBeVisible();
});

test('a thumbnail that cannot be loaded leaves a labelled placeholder', async () => {
  const item = {
    ...baseItem,
    author: { ...baseItem.author, avatar: 'https://example.test/avatar.jpg' },
    image: 'https://example.test/gone.jpg',
  };
  const host = await render(<FeedCard item={item} />);
  const thumbnail = () =>
    host.container.queryAll(
      (node) => node.type === 'Image' && node.props.source?.uri === item.image,
    )[0];
  await fireEvent(thumbnail(), 'error');
  expect(thumbnail()).toBeUndefined();
  expect(host.getByLabelText('图片加载失败')).toBeVisible();

  // A recycled cell starts over with its own picture.
  await host.rerender(<FeedCard item={{ ...item, id: 'next' }} />);
  expect(thumbnail()).toBeTruthy();
});

test('an anonymous author without an identity cannot open an empty profile route', async () => {
  const host = await render(
    <FeedCard
      item={{
        ...baseItem,
        author: { id: '', name: '匿名用户', avatar: '' },
      }}
    />,
  );
  expect(host.getByText('匿名用户')).toBeDisabled();
  await fireEvent.press(host.getByText('匿名用户'));
  expect(mockPush).not.toHaveBeenCalledWith(
    expect.objectContaining({ pathname: '/user/[id]' }),
  );
});

test.each([
  { id: 'answer-author-id', url_token: undefined },
  { id: 'answer-author-id', url_token: 'answer-author-token' },
])('an author profile opens using its own identity: %j', async (author) => {
  const host = await render(
    <FeedCard
      item={{ ...baseItem, author: { ...baseItem.author, ...author } }}
    />,
  );
  await fireEvent.press(host.getByText('合成作者'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/user/[id]',
    params: { id: author.url_token || author.id, avatar: '', name: '合成作者' },
  });
});

test('the action line still opens the author profile when the author row is hidden', async () => {
  const host = await render(
    <FeedCard
      item={{
        ...baseItem,
        actionText: '合成作者 回答了问题',
        hideAuthor: true,
      }}
    />,
  );
  await fireEvent.press(host.getByRole('link', { name: '查看合成作者的主页' }));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/user/[id]',
    params: { id: 'author', avatar: '', name: '合成作者' },
  });
});

test('opening an author passes the known avatar, name and headline to the profile', async () => {
  const host = await render(
    <FeedCard
      item={{
        ...baseItem,
        author: {
          ...baseItem.author,
          avatar: 'https://example.com/avatar.jpg',
          headline: '合成简介',
        },
      }}
    />,
  );
  await fireEvent.press(host.getByText('合成作者'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/user/[id]',
    params: {
      id: 'author',
      avatar: 'https://example.com/avatar.jpg',
      name: '合成作者',
      headline: '合成简介',
    },
  });
});

test('a recycled card shows the new item in the same commit', async () => {
  // A follow-up update after each recycle commit chains with FlashList's own
  // layout updates; a large page append then exceeds React's update depth.
  let commits = 0;
  const onRender = () => {
    commits += 1;
  };
  const host = await render(
    <Profiler id="card" onRender={onRender}>
      <FeedCard item={baseItem} />
    </Profiler>,
  );
  commits = 0;
  await host.rerender(
    <Profiler id="card" onRender={onRender}>
      <FeedCard
        item={{ ...baseItem, id: 'recycled', voteCount: 42, voted: 1 }}
      />
    </Profiler>,
  );
  expect(host.getByText('vote:1/42')).toBeTruthy();
  expect(commits).toBe(1);
});

test('a context-menu vote remains attached to its original item after recycling and ignores duplicate taps', async () => {
  let finish: (result: Awaited<ReturnType<typeof voteContent>>) => void =
    () => {};
  jest.mocked(voteContent).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const item: FeedItem = {
    id: 'original',
    type: 'answers',
    title: '合成原卡片',
    excerpt: '',
    author: { id: 'author', name: '合成作者', avatar: '' },
    image: null,
    voteCount: 10,
    commentCount: 0,
    voted: 0,
  };
  const host = await render(<FeedCard item={item} />);
  await fireEvent(host.getByText('合成原卡片'), 'longPress');
  await fireEvent.press(host.getByText('赞同'));
  await fireEvent.press(host.getByText('赞同'));
  expect(voteContent).toHaveBeenCalledTimes(1);
  await host.rerender(
    <FeedCard item={{ ...item, id: 'next', title: '合成新卡片' }} />,
  );
  expect(host.queryByText('赞同')).toBeNull();
  await act(() => finish({ voted: 1, voteCount: 11 }));
  expect(host.getByText('vote:0/10')).toBeTruthy();
  expect(updateContentInteractionCaches).toHaveBeenCalledWith(
    expect.anything(),
    { type: 'answers', id: 'original', voted: 1, voteCount: 11 },
  );
});

test.each(['answers', 'articles', 'pins', 'questions', 'videos'] as const)(
  'a %s feed card exposes its more entry and collection for supported content',
  async (type) => {
    const host = await render(
      <FeedCard item={{ ...baseItem, type, questionId: 'question' }} />,
    );
    if (type === 'answers' || type === 'articles') {
      expect(mockCollectionButton).toHaveBeenLastCalledWith({
        id: 'original',
        type: type === 'answers' ? 'answer' : 'article',
        isCollected: undefined,
        count: undefined,
        variant: 'inline',
      });
      expect(
        host
          .getAllByRole('button')
          .map((button) => button.props.accessibilityLabel)
          .slice(-3),
      ).toEqual(['收藏', '评论', '更多操作']);
    } else {
      expect(host.queryByRole('button', { name: '收藏' })).toBeNull();
    }
    expect(mockUseContentActions).not.toHaveBeenCalled();
    expect(mockShareMenuRender).not.toHaveBeenCalled();
    const stopPropagation = jest.fn();
    await fireEvent.press(host.getByRole('button', { name: '更多操作' }), {
      stopPropagation,
    });
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
    expect(host.getByText('更多:original')).toBeTruthy();
    expect(mockShareMenuProps.data).toMatchObject({
      id: 'original',
      questionId: 'question',
      isCollected: undefined,
    });
    await host.rerender(
      <FeedCard
        item={{ ...baseItem, type, id: 'next', title: '合成新卡片' }}
      />,
    );
    expect(host.queryByText('更多:original')).toBeNull();
    expect(host.queryByText('更多:next')).toBeNull();
    if (type === 'answers' || type === 'articles') {
      expect(mockCollectionButton).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: 'next' }),
      );
    }
  },
);

test('feed collection actions receive the current list state and refreshed count', async () => {
  const host = await render(
    <FeedCard item={{ ...baseItem, isCollected: true, favlistsCount: 0 }} />,
  );
  expect(mockCollectionButton).toHaveBeenLastCalledWith(
    expect.objectContaining({
      id: baseItem.id,
      isCollected: true,
      count: 0,
    }),
  );
  await host.rerender(
    <FeedCard item={{ ...baseItem, isCollected: false, favlistsCount: 12 }} />,
  );
  expect(mockCollectionButton).toHaveBeenLastCalledWith(
    expect.objectContaining({
      id: baseItem.id,
      isCollected: false,
      count: 12,
    }),
  );
});

test.each([false, true])(
  'recommendation feedback remains attached after recycling (performance mode %s)',
  async (performanceMode) => {
    useSettingsStore.setState({ performanceMode });
    const onUninterested = jest.fn(async () => {});
    const host = await render(
      <FeedCard
        item={baseItem}
        tab="recommend"
        onUninterested={onUninterested}
      />,
    );
    await fireEvent.press(host.getByRole('button', { name: '更多操作' }));
    const originalAction = mockShareMenuProps.additionalOptions?.find(
      (option) => option.key === 'uninterested',
    );
    expect(originalAction).toBeDefined();
    const nextItem = { ...baseItem, id: 'next', title: '合成下个推荐' };
    await host.rerender(
      <FeedCard
        item={nextItem}
        tab="recommend"
        onUninterested={onUninterested}
      />,
    );
    await originalAction?.onPress();
    expect(onUninterested).toHaveBeenLastCalledWith(baseItem);
    await fireEvent.press(host.getByRole('button', { name: '更多操作' }));
    await mockShareMenuProps.additionalOptions
      ?.find((option) => option.key === 'uninterested')
      ?.onPress();
    expect(onUninterested).toHaveBeenLastCalledWith(nextItem);
    await host.rerender(
      <FeedCard
        item={{ ...nextItem, isIdStable: false }}
        tab="recommend"
        onUninterested={onUninterested}
      />,
    );
    expect(mockShareMenuProps.additionalOptions).toEqual([]);
  },
);

test('feed previews use the shared action builder with the current content identity', async () => {
  const host = await render(
    <FeedCard item={{ ...baseItem, questionId: 'question' }} />,
  );
  await fireEvent(host.getByText('合成原卡片'), 'longPress');
  expect(mockUseContentActions).toHaveBeenLastCalledWith({
    type: 'answer',
    additionalOptions: [],
    data: expect.objectContaining({
      id: 'original',
      questionId: 'question',
      isCollected: undefined,
    }),
  });
  await fireEvent.press(host.getByText('复制链接'));
  expect(mockCopy).toHaveBeenCalledTimes(1);
});

test.each(['created_time', 'updated_time'] as const)(
  'feed navigation seeds the refreshed %s when other card fields are unchanged',
  async (field) => {
    const item = { ...baseItem, created_time: 100, updated_time: 200 };
    const host = await render(<FeedCard item={item} />);
    const refreshed = { ...item, [field]: 300 };
    await host.rerender(<FeedCard item={refreshed} />);
    await fireEvent.press(host.getByText('合成原卡片'));

    expect(seedAnswerPreviewEntry).toHaveBeenLastCalledWith(
      expect.any(Object),
      refreshed,
    );
  },
);

test('recycled card navigation updates answer context with the same item reference and leaves article routes alone', async () => {
  const host = await render(<FeedCard item={baseItem} />);
  await fireEvent.press(host.getByText('合成原卡片'));
  expect(seedAnswerPreviewEntry).toHaveBeenLastCalledWith(
    expect.any(Object),
    baseItem,
  );
  expect(mockPush).toHaveBeenLastCalledWith({
    pathname: '/answer/[id]',
    params: {
      id: baseItem.id,
      title: baseItem.title,
      questionId: undefined,
      answerScene: 'unknown',
    },
  });
  for (const tab of ['recommend', 'local', 'following']) {
    await host.rerender(<FeedCard item={baseItem} tab={tab} />);
    await fireEvent.press(host.getByText('合成原卡片'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/answer/[id]',
      params: expect.objectContaining({
        id: baseItem.id,
        source: 'feed',
        tab,
        answerScene: tab === 'following' ? 'unknown' : 'recommend',
      }),
    });
  }
  const contexts: Array<{
    context: AnswerReadingContext;
    route: AnswerReadingRouteParams;
  }> = [
    {
      context: {
        scene: 'profile_answer',
        memberId: 'owner-a',
        memberSort: 'created',
      },
      route: {
        answerScene: 'profile_answer',
        memberId: 'owner-a',
        memberSort: 'created',
      },
    },
    {
      context: {
        scene: 'profile_answer',
        memberId: 'owner-a',
        memberSort: 'voteups',
      },
      route: {
        answerScene: 'profile_answer',
        memberId: 'owner-a',
        memberSort: 'voteups',
      },
    },
    {
      context: {
        scene: 'profile_answer',
        memberId: 'owner-b',
        memberSort: 'voteups',
      },
      route: {
        answerScene: 'profile_answer',
        memberId: 'owner-b',
        memberSort: 'voteups',
      },
    },
    {
      context: { scene: 'question_feed' },
      route: { answerScene: 'question_feed' },
    },
  ];
  for (const { context, route } of contexts) {
    await host.rerender(<FeedCard item={baseItem} answerContext={context} />);
    await fireEvent.press(host.getByText('合成原卡片'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/answer/[id]',
      params: {
        id: baseItem.id,
        title: baseItem.title,
        questionId: undefined,
        ...route,
      },
    });
  }
  const article: FeedItem = { ...baseItem, type: 'articles' };
  for (const { context } of contexts.slice(0, 2)) {
    await host.rerender(<FeedCard item={article} answerContext={context} />);
    await fireEvent.press(host.getByText('合成原卡片'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/article/[id]',
      params: { id: article.id, title: article.title, questionId: undefined },
    });
  }
  await host.unmount();
});

test('ordinary creation cards navigate to answers and reset their more menu after identity recycling', async () => {
  const item = {
    id: 'original',
    title: '合成原创作',
    content: '合成正文'.repeat(40),
    question: { id: 'question', title: '合成问题' },
  };
  const host = await render(<CreationCard item={item} type="answer" />);
  expect(mockCollectionButton).toHaveBeenLastCalledWith({
    id: 'original',
    type: 'answer',
    isCollected: undefined,
    count: undefined,
    variant: 'inline',
  });
  expect(
    host
      .getAllByRole('button')
      .map((button) => button.props.accessibilityLabel)
      .slice(-3),
  ).toEqual(['评论', '收藏', '更多操作']);
  expect(host.queryByText('展开全文')).toBeNull();
  await fireEvent.press(host.getByText('合成原创作'));
  expect(seedAnswerPreviewEntry).toHaveBeenCalledWith(expect.any(Object), {
    ...item,
    type: 'answer',
  });
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/answer/[id]',
    params: {
      id: 'original',
      title: '合成原创作',
      questionId: 'question',
      answerScene: 'unknown',
    },
  });
  mockPush.mockClear();
  const stopPropagation = jest.fn();
  await fireEvent.press(host.getByRole('button', { name: '更多操作' }), {
    stopPropagation,
  });
  expect(stopPropagation).toHaveBeenCalledTimes(1);
  expect(mockPush).not.toHaveBeenCalled();
  expect(host.getByText('更多:original')).toBeTruthy();
  expect(mockShareMenuProps.data).toMatchObject({
    questionId: 'question',
    isCollected: undefined,
  });
  await host.rerender(
    <CreationCard item={{ ...item, id: 'next' }} type="answer" />,
  );
  expect(host.queryByText('更多:next')).toBeNull();
  expect(host.queryByText('收起回答')).toBeNull();
  expect(host.queryByText('展开全文')).toBeNull();
  expect(mockCollectionButton).toHaveBeenLastCalledWith(
    expect.objectContaining({ id: 'next', type: 'answer' }),
  );
});

test.each(['article', 'pin', 'question', 'video'] as const)(
  '%s creation cards expose collection only for supported content',
  async (type) => {
    const host = await render(
      <CreationCard
        item={{
          id: 'creation',
          title: '合成创作',
          relationship: { is_favorited: true },
          favlists_count: 12,
        }}
        type={type}
      />,
    );
    if (type === 'article') {
      expect(mockCollectionButton).toHaveBeenLastCalledWith({
        id: 'creation',
        type: 'article',
        isCollected: true,
        count: 12,
        variant: 'inline',
      });
    } else {
      expect(host.queryByRole('button', { name: '收藏' })).toBeNull();
      expect(mockCollectionButton).not.toHaveBeenCalled();
    }
  },
);

test.each(['lens', 'zvideo', undefined] as const)(
  'video feed cards route with their source %s and retain the legacy default',
  async (source) => {
    const item: FeedItem = { ...baseItem, type: 'videos', videoSource: source };
    const host = await render(<FeedCard item={item} />);
    await fireEvent.press(host.getByText('合成原卡片'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/video/[id]',
      params: { id: item.id, title: item.title, source: source || 'zvideo' },
    });
  },
);

test('a memoized video card with the same ID switches its playback namespace', async () => {
  const item: FeedItem = { ...baseItem, type: 'videos', videoSource: 'lens' };
  const host = await render(<FeedCard item={item} />);
  await fireEvent.press(host.getByText('合成原卡片'));
  expect(mockPush).toHaveBeenLastCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({ source: 'lens' }),
    }),
  );
  await host.rerender(<FeedCard item={{ ...item, videoSource: 'zvideo' }} />);
  await fireEvent.press(host.getByText('合成原卡片'));
  expect(mockPush).toHaveBeenLastCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({ source: 'zvideo' }),
    }),
  );
});

test.each([
  ['video', 'lens'],
  ['zvideo', 'zvideo'],
  [undefined, 'zvideo'],
] as const)(
  'collection creation cards retain raw video type %s when routing',
  async (rawType, source) => {
    const item = {
      id: '2088306465639604943',
      type: rawType,
      title: '收藏视频',
    };
    const host = await render(<CreationCard item={item} type="video" />);
    await fireEvent.press(host.getByText('收藏视频'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/video/[id]',
      params: { id: item.id, title: item.title, source },
    });
  },
);

describe('the Android title flight into an answer', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    useSettingsStore.setState({ answerReadingMode: 'detail' });
  });

  test('flies the title into the answer detail', async () => {
    useSettingsStore.setState({ answerReadingMode: 'detail' });
    const host = await render(
      <FeedCard item={{ ...baseItem, excerpt: '合成摘要' }} />,
    );
    // The card body: an answer title without a question opens directly.
    await fireEvent.press(host.getByText('合成摘要'));
    expect(mockTransitionTitle).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: '/answer/[id]' }),
    );
  });

  test.each(['answers', 'questions'] as const)(
    'opens a guest %s preview directly and keeps the question link distinct',
    async (type) => {
      mockCookies = null;
      useSettingsStore.setState({ answerReadingMode: 'detail' });
      const host = await render(
        <FeedCard
          item={{
            ...baseItem,
            type,
            questionId: 'question',
            excerpt: '合成摘要',
          }}
        />,
      );
      await fireEvent.press(host.getByText('合成摘要'));
      expect(mockTransitionTitle).not.toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenLastCalledWith(
        expect.objectContaining({ pathname: '/guest/detail' }),
      );

      await fireEvent.press(host.getByText('合成原卡片'));
      if (type === 'answers') {
        expect(mockTransitionTitle).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenLastCalledWith(
          expect.objectContaining({ pathname: '/question/[id]' }),
        );
      } else {
        expect(mockTransitionTitle).not.toHaveBeenCalled();
        expect(mockPush).toHaveBeenLastCalledWith(
          expect.objectContaining({ pathname: '/guest/detail' }),
        );
      }
    },
  );

  test('opens a preview list without a flight, since nothing there receives it', async () => {
    useSettingsStore.setState({ answerReadingMode: 'preview-list' });
    const host = await render(
      <FeedCard item={{ ...baseItem, excerpt: '合成摘要' }} />,
    );
    // The card body: an answer title without a question opens directly.
    await fireEvent.press(host.getByText('合成摘要'));
    expect(mockTransitionTitle).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: '/answer/[id]' }),
    );
  });
});

test.each([
  [{}, true],
  [{ relationship: { is_favorited: false } }, false],
])(
  'creation cards fall back to the default collected state only without a reported one (%j)',
  async (state, expected) => {
    const item = {
      id: 'collected-answer',
      question: { id: 'question', title: '合成问题' },
      author: { id: 'author', name: '合成作者', avatar_url: '' },
      ...state,
    };
    await render(<CreationCard item={item} type="answer" defaultCollected />);
    expect(mockCollectionButton).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: 'collected-answer',
        isCollected: expected,
      }),
    );
  },
);

test('a question card says how it is doing where other cards show votes', async () => {
  const question: FeedItem = {
    ...baseItem,
    type: 'questions',
    excerpt: '',
    actionText: undefined,
    created_time: new Date(2023, 4, 1, 12).getTime() / 1000,
    answerCount: 12,
    followerCount: 30,
  };
  const host = await render(<FeedCard item={question} />);
  expect(host.getByText('12 个回答 · 30 人关注 · 2023-05-01')).toBeTruthy();
  // The row is lower than the button, whose touch target must stay full size.
  expect(host.getByLabelText('更多操作')).toHaveStyle({
    width: 44,
    height: 44,
    marginVertical: -8,
  });

  await host.rerender(<FeedCard item={{ ...question, answerCount: 13 }} />);
  expect(host.getByText(/^13 个回答/)).toBeTruthy();

  await host.rerender(<FeedCard item={baseItem} />);
  expect(host.queryByText(/个回答/)).toBeNull();
  expect(host.getByLabelText('更多操作')).not.toHaveStyle({
    marginVertical: -8,
  });
});

test('a followed person is shown with a picture, and the writer in the excerpt', async () => {
  const actor = {
    id: 'actor',
    url_token: 'actor-token',
    name: 'invalid s',
    avatar: 'https://example.test/actor.jpg',
  };
  const liked: FeedItem = {
    ...baseItem,
    actor,
    actionText: 'invalid s 赞同了回答 · 7小时前',
    excerpt: '合成摘要',
  };
  const host = await render(<FeedCard item={liked} />);
  expect(host.getByText('invalid s')).toBeTruthy();
  expect(host.getByText('赞同了回答 · 7小时前')).toBeTruthy();
  const pictures = host.container
    .queryAll((node) => node.type === 'Image')
    .map((node) => node.props.source?.uri);
  expect(pictures).toEqual([actor.avatar]);

  await fireEvent.press(
    host.getByRole('link', { name: '查看invalid s的主页' }),
  );
  expect(mockPush).toHaveBeenLastCalledWith({
    pathname: '/user/[id]',
    params: { id: 'actor-token', avatar: actor.avatar, name: 'invalid s' },
  });
  await fireEvent.press(host.getByText('合成作者：'), {
    stopPropagation: jest.fn(),
  });
  expect(mockPush).toHaveBeenLastCalledWith({
    pathname: '/user/[id]',
    params: { id: 'author', avatar: '', name: '合成作者' },
  });

  // Without words to put it in front of, the writer keeps a row.
  await host.rerender(<FeedCard item={{ ...liked, excerpt: '' }} />);
  expect(host.getByText('合成作者')).toBeTruthy();

  // Their own post needs no second name.
  await host.rerender(
    <FeedCard
      item={{ ...liked, hideAuthor: true, actionText: 'invalid s 发布了想法' }}
    />,
  );
  expect(host.getByText('发布了想法')).toBeTruthy();
  expect(host.queryByText('合成作者：')).toBeNull();
});

test('从自己的收藏夹点开回答，收藏状态一起带过去', async () => {
  useSettingsStore.setState({ answerReadingMode: 'preview-list' });
  const item = {
    id: 'collected-seed',
    question: { id: 'question', title: '合成问题' },
    author: { id: 'author', name: '合成作者', avatar_url: '' },
    content: '<p>合成正文</p>',
  };
  const host = await render(
    <CreationCard item={item} type="answer" defaultCollected />,
  );
  await fireEvent.press(host.getByText('合成问题'));
  expect(seedAnswerPreviewEntry).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ id: 'collected-seed', isCollected: true }),
  );
});
