import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import {
  getCommentStickers,
  getMember,
  getNotifications,
  markAllNotificationsRead,
} from '../src/api/zhihu';
import NotificationScreen from '../src/app/notifications/index';
import type {
  ZhihuNotificationItem,
  ZhihuNotificationResponse,
} from '../src/types/zhihu';

const mockNavigation = { setOptions: jest.fn() };
const mockRouter = { push: jest.fn() };
let mockBlur: () => void = () => {};
jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: 'ThemedLoadingIndicator',
}));
jest.mock('@shopify/flash-list', () => ({
  FlashList: jest.requireActual('react-native').FlatList,
}));
jest.mock('expo-router', () => ({
  useNavigation: () => mockNavigation,
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => undefined | (() => void)) =>
    jest.requireActual('react').useEffect(() => {
      const blur = effect();
      mockBlur = blur ?? (() => {});
      return blur;
    }, [effect]),
}));
jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: {
      View: native.View,
      Text: native.Text,
      ScrollView: native.ScrollView,
      createAnimatedComponent: (component: unknown) => component,
    },
    interpolateColor: () => '#000',
    useAnimatedStyle: (style: () => object) => style(),
    useEvent: () => () => {},
    useSharedValue: (value: number) =>
      jest.requireActual('react').useRef({ value }).current,
  };
});
jest.mock('../src/hooks/useTabStripFollow', () => ({
  useTabStripFollow: () => ({
    scrollRef: { current: null },
    onScroll: () => {},
    setViewportWidth: () => {},
    setContentWidth: () => {},
    setTabLayout: () => {},
  }),
}));
let mockSettleOn: (page: number) => void = () => {};
const mockSetPage = jest.fn((page: number) => mockSettleOn(page));
jest.mock('react-native-pager-view', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const { View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: react.forwardRef(
      (
        props: {
          children: ReactNode;
          onPageSelected: (event: {
            nativeEvent: { position: number };
          }) => void;
        },
        ref,
      ) => {
        mockSettleOn = (position) =>
          props.onPageSelected({ nativeEvent: { position } });
        react.useImperativeHandle(ref, () => ({ setPage: mockSetPage }));
        return <View>{props.children}</View>;
      },
    ),
  };
});
jest.mock('../src/api/client', () => ({ __esModule: true, default: {} }));
jest.mock('../src/api/zhihu', () => ({
  getCommentStickers: jest.fn(),
  getMember: jest.fn(),
  getNotifications: jest.fn(),
  markAllNotificationsRead: jest.fn(),
}));
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/Themed', () => {
  const native = jest.requireActual('react-native');
  return { Text: native.Text, View: native.View, useThemeColor: () => '#00f' };
});
jest.mock('../src/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('../src/components/StableAvatar', () => ({
  StableAvatar: ({ uri }: { uri: string }) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').Text, null, uri),
}));

const vote: ZhihuNotificationItem = {
  id: 1,
  type: 'notification',
  create_time: 1,
  is_read: false,
  merge_count: 36,
  content: {
    verb: '赞同了你的回答',
    actors: ['甲', '乙', '丙', '丁', '戊'].map((name) => ({
      name,
      url_token: name,
    })),
    target: {
      text: '合成问题',
      link: 'https://www.zhihu.com/question/42/answer/84',
    },
  },
};
const reply: ZhihuNotificationItem = {
  id: 2,
  type: 'notification',
  create_time: 1,
  is_read: true,
  merge_count: 1,
  content: {
    verb: '评论了你的回答',
    actors: [{ name: '丁一', url_token: 'ding' }],
    extend: { text: '没绷住[捂脸]' },
    target: { text: '合成回答' },
  },
};

const clients: QueryClient[] = [];
// Avatars and stickers are kept for a day; their timers would hold Jest open.
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

function mount() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { gcTime: Infinity },
    },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <NotificationScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(markAllNotificationsRead).mockResolvedValue({});
  jest.mocked(getCommentStickers).mockResolvedValue({});
  jest.mocked(getMember).mockImplementation(async (id) => {
    if (id === 'ding') throw new Error('synthetic');
    return { avatar_url: `https://pic.example/${id}` } as Awaited<
      ReturnType<typeof getMember>
    >;
  });
  jest.mocked(getNotifications).mockResolvedValue({
    data: [vote, reply],
    paging: { is_end: true },
  } as ZhihuNotificationResponse);
});

test('everything is marked as read on leaving, and only after a list was shown', async () => {
  let deliver: (value: ZhihuNotificationResponse) => void = () => {};
  jest.mocked(getNotifications).mockReturnValue(
    new Promise((resolve) => {
      deliver = resolve;
    }),
  );
  const host = await mount();
  expect(markAllNotificationsRead).not.toHaveBeenCalled();
  await act(async () =>
    deliver({
      data: [vote, reply],
      paging: { is_end: true },
    } as ZhihuNotificationResponse),
  );
  expect(await host.findAllByLabelText('未读')).toHaveLength(1);
  // 点开一条只是盖住这一页，后面的页和别的标签还要靠未读状态标出新的。
  await act(async () => mockBlur());
  expect(markAllNotificationsRead).not.toHaveBeenCalled();
  await host.unmount();
  await waitFor(() =>
    expect(markAllNotificationsRead).toHaveBeenCalledTimes(1),
  );
});

test('a merged item names two people and counts all of them', async () => {
  const host = await mount();
  expect(await host.findByText('甲、乙 等 36 人')).toBeTruthy();
  expect(host.getByText('合成问题').props.numberOfLines).toBe(1);
  await fireEvent.press(host.getByText('合成问题'));
  expect(mockRouter.push).toHaveBeenCalledWith('/answer/84');
});

test('looks up one picture per row and falls back to the first character', async () => {
  const host = await mount();
  expect(
    await host.findByText('https://pic.example/甲', {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  expect(host.getByText('丁', { includeHiddenElements: true })).toBeTruthy();
  expect(jest.mocked(getMember).mock.calls.map(([id]) => id)).toEqual([
    '甲',
    'ding',
  ]);
});

test('loads sticker pictures only when a label needs them', async () => {
  jest
    .mocked(getCommentStickers)
    .mockResolvedValue({ '[捂脸]': 'https://pic.example/face.png' });
  const host = await mount();
  expect(await host.findByLabelText('[捂脸]')).toBeTruthy();

  jest.mocked(getCommentStickers).mockClear();
  jest.mocked(getNotifications).mockResolvedValue({
    data: [vote],
    paging: { is_end: true },
  } as ZhihuNotificationResponse);
  const plain = await mount();
  await plain.findByText('甲、乙 等 36 人');
  expect(getCommentStickers).not.toHaveBeenCalled();
});

test('swiping or tapping to a tab loads it once and keeps the lists already read', async () => {
  jest.mocked(getNotifications).mockImplementation(
    async (_url, type) =>
      ({
        data: type === 'comment' ? [reply] : [vote],
        paging: { is_end: true },
      }) as ZhihuNotificationResponse,
  );
  const requested = () =>
    jest.mocked(getNotifications).mock.calls.map(([, type]) => type);
  const host = await mount();
  await host.findByText('甲、乙 等 36 人');
  expect(requested()).toEqual(['all']);

  await act(async () => mockSettleOn(2));
  expect(await host.findByText('丁一')).toBeTruthy();
  expect(host.getByText('甲、乙 等 36 人')).toBeTruthy();
  expect(host.getByRole('tab', { name: '评论' })).toBeSelected();
  expect(host.getByRole('tab', { name: '全部' })).not.toBeSelected();

  await fireEvent.press(host.getByRole('tab', { name: '全部' }));
  expect(mockSetPage).toHaveBeenCalledWith(0);
  await act(async () => mockSettleOn(2));
  expect(requested()).toEqual(['all', 'comment']);

  await host.unmount();
  await waitFor(() =>
    expect(markAllNotificationsRead).toHaveBeenCalledTimes(1),
  );
});
