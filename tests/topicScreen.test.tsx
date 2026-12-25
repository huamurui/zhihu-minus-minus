import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import {
  getBestAnswerers,
  getTopic,
  getTopicChildren,
  getTopicFeed,
  getTopicParents,
} from '../src/api/zhihu/topic';
import TopicDetail from '../src/app/topic/[id]';
import type { ProfileTabListProps } from '../src/components/profile/ProfileTabList';
import { getProfileHeaderOffset } from '../src/utils/profileScroll';

interface MockPagerProps {
  children: ReactNode;
  onPageScroll: (event: {
    eventName: string;
    position: number;
    offset: number;
  }) => void;
  onPageSelected: (event: { nativeEvent: { position: number } }) => void;
  onPageScrollStateChanged: (event: {
    nativeEvent: { pageScrollState: string };
  }) => void;
}

let mockPager: MockPagerProps;
const mockSetPage = jest.fn();
const mockLists = new Map<string, ProfileTabListProps>();
const mockScrollTo = jest.fn();

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: '19550228' }),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('react-native-pager-view', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const { View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: react.forwardRef((props: MockPagerProps, ref) => {
      mockPager = props;
      react.useImperativeHandle(ref, () => ({ setPage: mockSetPage }));
      return <View>{props.children}</View>;
    }),
  };
});
jest.mock('react-native-reanimated', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: {
      View: native.View,
      Text: native.Text,
      createAnimatedComponent: (component: unknown) => component,
    },
    interpolateColor: () => '#000',
    useAnimatedStyle: (style: () => object) => style(),
    useEvent: (handler: unknown) => handler,
    useSharedValue: (value: unknown) => react.useRef({ value }).current,
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 20, left: 0 }),
}));
jest.mock('../src/components/profile/ProfileTabList', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const { View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    ProfileTabList: react.forwardRef((props: ProfileTabListProps, ref) => {
      mockLists.set(props.label, props);
      react.useImperativeHandle(ref, () => ({
        scrollToOffset: (offset: number) => mockScrollTo(props.label, offset),
        getRestingOffset: () => props.offsets.value[props.index],
      }));
      return (
        <View>
          {props.query.data.map((item) => (
            <View key={props.keyExtractor(item)}>{props.renderItem(item)}</View>
          ))}
        </View>
      );
    }),
  };
});
jest.mock('../src/components/Themed', () => {
  const native = jest.requireActual('react-native');
  return {
    Text: native.Text,
    View: native.View,
    useThemeColor: () => '#1364cc',
  };
});
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => null,
}));
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/FeedCard', () => ({
  FeedCard: ({ item }: { item: { title: string } }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{item.title}</Text>;
  },
}));
jest.mock('../src/components/CollapsedContentRow', () => ({
  CollapsedContentRow: () => null,
}));
jest.mock('../src/components/FollowButton', () => ({
  FollowButton: () => null,
}));
jest.mock('../src/components/ImagePreviewModal', () => ({
  ImagePreviewModal: () => null,
}));
jest.mock('../src/components/QueryErrorView', () => ({
  QueryErrorView: () => null,
}));
jest.mock('../src/components/StableAvatar', () => ({
  StableAvatar: () => null,
}));
jest.mock('../src/hooks/useContentListFilter', () => ({
  useContentListFilter: () => ({
    filterItems: (items: unknown[]) => items,
    collapsedRowProps: {},
    resetCollapsed: () => {},
  }),
}));
jest.mock('../src/hooks/useOptimisticToggle', () => ({
  useOptimisticToggle: () => ({ isPending: false, mutate: jest.fn() }),
}));
jest.mock('../src/api/client', () => ({ __esModule: true, default: {} }));
jest.mock('../src/api/zhihu/topic', () => ({
  followTopic: jest.fn(),
  unfollowTopic: jest.fn(),
  getTopic: jest.fn(),
  getTopicFeed: jest.fn(),
  getTopicParents: jest.fn(),
  getTopicChildren: jest.fn(),
  getBestAnswerers: jest.fn(),
}));

const client = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});
let finishTopic: (value: unknown) => void;

beforeEach(() => {
  jest.clearAllMocks();
  mockLists.clear();
  client.clear();
  jest.mocked(getTopic).mockReturnValue(
    new Promise((resolve) => {
      finishTopic = resolve as (value: unknown) => void;
    }),
  );
  jest.mocked(getTopicFeed).mockImplementation(
    async (_id, type) =>
      ({
        data: [{ id: `${type}-1`, type: 'question', title: `${type} 的问题` }],
        paging: { is_end: true },
      }) as unknown as Awaited<ReturnType<typeof getTopicFeed>>,
  );
  for (const load of [getTopicParents, getTopicChildren, getBestAnswerers])
    jest.mocked(load).mockResolvedValue({ data: [] } as never);
});

const list = (label: string) => {
  const props = mockLists.get(label);
  if (!props) throw new Error(`No list for ${label}`);
  return props;
};
const swipeTo = (position: number) =>
  act(async () => {
    mockPager.onPageScrollStateChanged({
      nativeEvent: { pageScrollState: 'dragging' },
    });
    mockPager.onPageSelected({ nativeEvent: { position } });
  });

async function openTopic() {
  const host = await render(
    <QueryClientProvider client={client}>
      <TopicDetail />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(getTopicFeed).toHaveBeenCalled());
  return host;
}

async function showHeader(host: Awaited<ReturnType<typeof openTopic>>) {
  await act(async () =>
    finishTopic({ id: '19550228', name: '互联网', followers_count: 3 }),
  );
  // 测量事件会从标签传到装着它们的那一行。
  await fireEvent(await host.findByRole('tab', { name: '精华' }), 'layout', {
    nativeEvent: { layout: { x: 0, y: 150, width: 400, height: 46 } },
  });
}

test('lists wait for the topic header, then sit right under it', async () => {
  const host = await openTopic();
  expect(list('精华').headerHeight).toBe(0);
  expect(host.queryByRole('tab', { name: '精华' })).toBeNull();

  await showHeader(host);
  expect(host.getByText('互联网')).toBeTruthy();
  expect(list('精华')).toMatchObject({
    headerHeight: 196,
    collapseDistance: 150,
  });
});

test('话题资料和列表先后到时，只有一个加载圈，列表自己不再画', async () => {
  let finishFeed: (value: unknown) => void = () => undefined;
  jest.mocked(getTopicFeed).mockReturnValue(
    new Promise((resolve) => {
      finishFeed = resolve;
    }) as never,
  );
  const host = await openTopic();
  const rings = () => [
    host.queryAllByLabelText('正在加载').length,
    host.container.queryAll((node) => node.type === 'ActivityIndicator').length,
  ];
  expect(rings()).toEqual([1, 0]);

  await showHeader(host);
  expect(rings()).toEqual([1, 0]);
  expect(list('精华').hideInitialLoadingIndicator).toBe(true);

  await act(async () => finishFeed({ data: [], paging: { is_end: true } }));
  await waitFor(() => expect(rings()).toEqual([0, 0]));
  expect(list('精华').hideInitialLoadingIndicator).toBe(false);
});

test('swiping to a tab loads it once, and unvisited tabs stay unloaded', async () => {
  const host = await openTopic();
  await showHeader(host);
  expect(await host.findByText('top-answers 的问题')).toBeTruthy();
  expect(getTopicParents).not.toHaveBeenCalled();
  expect(list('等待回答').query.isLoading).toBe(true);

  await swipeTo(1);
  expect(await host.findByText('unanswered 的问题')).toBeTruthy();
  expect(host.getByText('top-answers 的问题')).toBeTruthy();
  expect(host.getByRole('tab', { name: '等待回答' })).toBeSelected();
  expect(list('精华').active).toBe(false);

  await swipeTo(2);
  expect(await host.findByText('暂无话题层级数据')).toBeTruthy();
  await swipeTo(0);
  await swipeTo(1);
  expect(jest.mocked(getTopicFeed).mock.calls.map(([, type]) => type)).toEqual([
    'top-answers',
    'unanswered',
  ]);
  expect(getTopicParents).toHaveBeenCalledTimes(1);
});

test('the header holds still from the very first frame of a swipe', async () => {
  const host = await openTopic();
  await showHeader(host);
  const { offsets } = list('精华');
  offsets.value = [900, 0, 0];
  mockPager.onPageScroll({
    eventName: 'topPageScroll/onPageScroll',
    position: 0,
    offset: 0.05,
  });
  expect(getProfileHeaderOffset(offsets.value, 0.05, 150)).toBe(150);
});

test('changing tab keeps the header where it is', async () => {
  const host = await openTopic();
  await showHeader(host);

  // 头部收起一半时换页，另外两页也停在一半。
  list('精华').offsets.value = [60, 0, 0];
  await fireEvent.press(host.getByRole('tab', { name: '等待回答' }));
  expect(mockSetPage).toHaveBeenCalledWith(1);
  expect(mockScrollTo.mock.calls).toEqual([
    ['等待回答', 60],
    ['话题结构', 60],
  ]);
  await act(async () =>
    mockPager.onPageSelected({ nativeEvent: { position: 1 } }),
  );

  // 已经收起后换回来，之前读到的位置不丢。
  mockScrollTo.mockClear();
  list('精华').offsets.value = [900, 400, 60];
  await swipeTo(2);
  expect(mockScrollTo.mock.calls).toEqual([
    ['精华', 900],
    ['话题结构', 150],
  ]);
});
