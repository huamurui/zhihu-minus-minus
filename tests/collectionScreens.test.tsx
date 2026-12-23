import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import {
  getCollection,
  getCollectionDetail,
  getMyCollections,
  updateCollection,
} from '../src/api/zhihu';
import CollectionDetailScreen from '../src/app/collections/[id]';
import MyCollectionsScreen from '../src/app/collections/index';
import { CollectionSelectorModal } from '../src/components/CollectionSelectorModal';
import { PROFILE_TRAILING_ACTION } from '../src/components/navigation/ProfileStackActions';
import { NativeGlassStackContext } from '../src/features/adaptive-layout/NativeBackProvider';
import { collectionSelectorStatusKey } from '../src/hooks/useCollectionSelectionToggle';
import { useCollectionStore } from '../src/store/useCollectionStore';
import { useSettingsStore } from '../src/store/useSettingsStore';

let mockCookies: string | null = 'z_c0=synthetic';
const mockNavigation = { setOptions: jest.fn() };
const mockRouter = { push: jest.fn() };
const mockVideoTypes = new Map<string, string | undefined>();
const mockDefaultCollected = new Map<string, boolean | undefined>();
let mockMe: { id: string } | null = { id: 'synthetic-me' };
jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: 'ThemedLoadingIndicator',
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../src/utils/contentCache', () => ({
  updateContentInteractionCaches: jest.fn(),
}));
jest.mock('../src/api/client', () => ({
  hasAuthenticationCookie: (cookies: string | null) => Boolean(cookies),
}));
jest.mock('../src/api/zhihu', () => ({
  getCollection: jest.fn(),
  getCollectionDetail: jest.fn(),
  getMyCollections: jest.fn(),
  createCollection: jest.fn(),
  updateCollection: jest.fn(),
  deleteCollection: jest.fn(),
}));
jest.mock('expo-router', () => ({
  useNavigation: () => mockNavigation,
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: '17' }),
}));
jest.mock('../src/store/useAuthStore', () => ({
  useAuthStore: (
    selector: (state: {
      cookies: string | null;
      me: { id: string } | null;
    }) => unknown,
  ) => selector({ cookies: mockCookies, me: mockMe }),
}));
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/Themed', () => {
  const native = jest.requireActual('react-native');
  return { Text: native.Text, View: native.View, useThemeColor: () => '#00f' };
});
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => null,
}));
jest.mock('../src/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('../src/components/CreationCard', () => ({
  CreationCard: ({
    item,
    type,
    defaultCollected,
  }: {
    item: { id: string; type?: string };
    type: string;
    defaultCollected?: boolean;
  }) => {
    if (type === 'video') mockVideoTypes.set(item.id, item.type);
    mockDefaultCollected.set(item.id, defaultCollected);
    return jest
      .requireActual('react')
      .createElement(
        jest.requireActual('react-native').Text,
        null,
        `${type}:${item.id}`,
      );
  },
}));
jest.mock('../src/components/overlays/SheetScrollView', () => ({
  SheetScrollView: jest.requireActual('react-native').ScrollView,
}));
jest.mock('../src/components/overlays/BottomSheet', () => ({
  BottomSheet: ({
    visible,
    children,
    headerLeft,
    headerRight,
    dismissible = true,
    onClose,
  }: {
    visible: boolean;
    children: ReactNode;
    headerLeft?: ReactNode;
    headerRight?: ReactNode;
    dismissible?: boolean;
    onClose: () => void;
  }) => {
    const { createElement } = jest.requireActual('react');
    const { View, Pressable, Text } = jest.requireActual('react-native');
    return visible
      ? createElement(
          View,
          {
            testID: 'collection-editor',
            accessibilityState: { busy: !dismissible },
          },
          headerLeft,
          headerRight,
          children,
          createElement(
            Pressable,
            { disabled: !dismissible, onPress: onClose },
            createElement(Text, null, '关闭收藏夹'),
          ),
        )
      : null;
  },
}));
jest.mock('../src/components/overlays/ActionSheet', () => ({
  ActionSheet: ({
    visible,
    options,
  }: {
    visible: boolean;
    options: Array<{ key: string; label: string; onPress: () => void }>;
  }) => {
    const { createElement } = jest.requireActual('react');
    const { Pressable, Text } = jest.requireActual('react-native');
    return visible
      ? options.map((option) =>
          createElement(
            Pressable,
            { key: option.key, onPress: option.onPress },
            createElement(Text, null, option.label),
          ),
        )
      : null;
  },
}));
jest.mock('../src/components/CollectionEditorForm', () => ({
  CollectionEditorForm: ({ onSubmit }: { onSubmit: () => void }) => {
    const { createElement } = jest.requireActual('react');
    const { Pressable, Text } = jest.requireActual('react-native');
    return createElement(
      Pressable,
      { onPress: onSubmit },
      createElement(Text, null, '保存收藏夹'),
    );
  },
}));
let mockList: { data: unknown[]; onEndReached?: () => void };
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({
    data,
    onEndReached,
    renderItem,
    refreshControl,
    ListEmptyComponent,
    keyExtractor,
  }: {
    keyExtractor: (item: unknown) => string;
    data: unknown[];
    renderItem: (info: { item: unknown }) => ReactNode;
    refreshControl?: ReactNode;
    ListEmptyComponent: () => ReactNode;
    onEndReached?: () => void;
  }) => {
    const { onRefresh, refreshing } = jest
      .requireActual<typeof import('./helpers/refreshControl')>(
        './helpers/refreshControl',
      )
      .getRefreshProps(refreshControl);
    mockList = { data, onEndReached };
    const { createElement } = jest.requireActual('react');
    const { View, Pressable, Text } = jest.requireActual('react-native');
    return createElement(
      View,
      { testID: 'collection-list', accessibilityState: { busy: refreshing } },
      onRefresh
        ? createElement(
            Pressable,
            { onPress: onRefresh },
            createElement(Text, null, '刷新'),
          )
        : null,
      data.length
        ? data.map((item) =>
            createElement(
              View,
              { key: keyExtractor(item) },
              renderItem({ item }),
            ),
          )
        : createElement(ListEmptyComponent),
    );
  },
}));

function createClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCookies = 'z_c0=synthetic';
  mockMe = { id: 'synthetic-me' };
  mockDefaultCollected.clear();
  jest.mocked(getMyCollections).mockResolvedValue({
    data: [{ id: 17, title: '合成收藏夹', is_public: true }],
    paging: { is_end: true, next: '' },
  });
});

test('back from creating a folder returns to the open collection selector', async () => {
  const client = createClient();
  client.setQueryData(collectionSelectorStatusKey('1', 'answer'), {
    data: [],
  });
  useCollectionStore.getState().openSelector('1', 'answer');
  const host = await render(
    <QueryClientProvider client={client}>
      <CollectionSelectorModal />
    </QueryClientProvider>,
  );
  await fireEvent.press(host.getByRole('button', { name: '新建收藏夹' }));
  await fireEvent.press(host.getByRole('button', { name: '返回收藏夹列表' }));
  expect(host.getByRole('button', { name: '完成选择收藏夹' })).toBeEnabled();
  await fireEvent.press(host.getByRole('button', { name: '完成选择收藏夹' }));
  expect(host.queryByTestId('collection-editor')).toBeNull();
  await host.unmount();
  client.clear();
});

test('collection details decode the description and keep paragraph breaks', async () => {
  const client = createClient();
  client.setQueryData(['collection-detail', '17'], {
    collection: {
      id: 17,
      title: '收藏夹',
      description: '<p>甲 &amp; 乙</p><p>第二段</p>',
    },
  });
  client.setQueryData(['collection-contents', '17'], {
    pages: [{ data: [], paging: { is_end: true } }],
    pageParams: [0],
  });
  const host = await render(
    <QueryClientProvider client={client}>
      <CollectionDetailScreen />
    </QueryClientProvider>,
  );
  expect(
    host.getByText('甲 & 乙\n第二段', { normalizer: (text) => text }),
  ).toBeVisible();
  await host.unmount();
  client.clear();
});

test('guest collections show login guidance without making authenticated requests', async () => {
  mockCookies = null;
  const client = createClient();
  const host = await render(
    <QueryClientProvider client={client}>
      <MyCollectionsScreen />
    </QueryClientProvider>,
  );
  expect(host.getByText('登录后查看收藏夹，点此登录')).toBeTruthy();
  expect(getMyCollections).not.toHaveBeenCalled();
  expect(host.queryByText('刷新')).toBeNull();
  await host.unmount();
  client.clear();
});

test('editing a collection invalidates the exact cached detail with its route id', async () => {
  jest.mocked(updateCollection).mockResolvedValue({});
  const client = createClient();
  client.setQueryData(['collection-detail', '17'], {
    collection: { title: '旧名称' },
  });
  client.setQueryData(['collection-detail', '18'], {
    collection: { title: '保留' },
  });
  const host = await render(
    <QueryClientProvider client={client}>
      <MyCollectionsScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(host.getByText('合成收藏夹')).toBeTruthy());
  await fireEvent(host.getByText('合成收藏夹'), 'longPress');
  await fireEvent.press(host.getByText('编辑收藏夹'));
  await fireEvent.press(host.getByText('保存收藏夹'));
  await waitFor(() =>
    expect(
      client.getQueryState(['collection-detail', '17'])?.isInvalidated,
    ).toBe(true),
  );
  expect(client.getQueryState(['collection-detail', '18'])?.isInvalidated).toBe(
    false,
  );
  await host.unmount();
  client.clear();
});

test('collection refresh requests only the first page and preserves question and video types', async () => {
  jest.mocked(getCollection).mockResolvedValue({
    collection: { id: 17, title: '合成收藏夹' },
    status: 0,
    message: '',
  });
  let finish: (page: Awaited<ReturnType<typeof getCollectionDetail>>) => void =
    () => {};
  jest.mocked(getCollectionDetail).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const refreshedPage = {
    data: [
      { content: { id: 'q', type: 'question' }, created: '' },
      { content: { id: 'v', type: 'zvideo' }, created: '' },
      { content: { id: 'lens', type: 'video' }, created: '' },
    ],
    paging: { is_end: true, next: '' },
  };
  const client = createClient();
  client.setQueryData(['collection-contents', '17'], {
    pages: [
      { data: [], paging: { is_end: false } },
      { data: [], paging: { is_end: true } },
    ],
    pageParams: [0, 20],
  });
  const host = await render(
    <QueryClientProvider client={client}>
      <CollectionDetailScreen />
    </QueryClientProvider>,
  );
  await fireEvent.press(host.getByText('刷新'));
  await waitFor(() =>
    expect(
      host.getByTestId('collection-list').props.accessibilityState.busy,
    ).toBe(true),
  );
  await act(() => finish(refreshedPage));
  await waitFor(() => expect(host.getByText('question:q')).toBeTruthy());
  expect(host.getByText('video:v')).toBeTruthy();
  expect(host.getByText('video:lens')).toBeTruthy();
  expect(mockVideoTypes.get('v')).toBe('zvideo');
  expect(mockVideoTypes.get('lens')).toBe('video');
  expect(
    host.getByTestId('collection-list').props.accessibilityState.busy,
  ).toBe(false);
  expect(getCollectionDetail).toHaveBeenCalledTimes(1);
  expect(getCollectionDetail).toHaveBeenCalledWith('17', 20, 0);
  await host.unmount();
  client.clear();
});

test('a failed next page keeps the same rows, so the list does not ask again', async () => {
  jest.mocked(getCollection).mockResolvedValue({
    collection: { id: 17, title: '合成收藏夹', creator: { id: 'someone' } },
    status: 0,
    message: '',
  } as Awaited<ReturnType<typeof getCollection>>);
  jest
    .mocked(getCollectionDetail)
    .mockResolvedValueOnce({
      data: [{ content: { id: 'q', type: 'question' }, created: '' }],
      paging: {
        is_end: false,
        next: 'https://www.zhihu.com/api/v4/collections/17/items?offset=20',
      },
    } as Awaited<ReturnType<typeof getCollectionDetail>>)
    .mockRejectedValueOnce(new Error('合成失败'));
  const client = createClient();
  const host = await render(
    <QueryClientProvider client={client}>
      <CollectionDetailScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(host.getByText('question:q')).toBeTruthy());
  // FlashList checks the end again whenever it is given another array.
  const rows = mockList.data;
  await act(async () => mockList.onEndReached?.());
  await waitFor(() => expect(getCollectionDetail).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(
      client.getQueryState(['collection-contents', '17'])?.fetchStatus,
    ).toBe('idle'),
  );
  // The query tells the page about the failure in a later task.
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(mockList.data).toBe(rows);
  await host.unmount();
  client.clear();
});

test('saving keeps the collection editor mounted and disables dismiss gestures', async () => {
  let finish: (response: Awaited<ReturnType<typeof updateCollection>>) => void =
    () => {};
  jest.mocked(updateCollection).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const client = createClient();
  const host = await render(
    <QueryClientProvider client={client}>
      <MyCollectionsScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(host.getByText('合成收藏夹')).toBeTruthy());
  await fireEvent(host.getByText('合成收藏夹'), 'longPress');
  await fireEvent.press(host.getByText('编辑收藏夹'));
  await fireEvent.press(host.getByText('保存收藏夹'));
  await waitFor(() =>
    expect(
      host.getByTestId('collection-editor').props.accessibilityState.busy,
    ).toBe(true),
  );
  await fireEvent.press(host.getByText('关闭收藏夹'));
  expect(host.getByText('保存收藏夹')).toBeTruthy();
  await act(() => finish({}));
  await waitFor(() =>
    expect(host.queryByTestId('collection-editor')).toBeNull(),
  );
  await host.unmount();
  client.clear();
});

test.each([
  ['own collection', { id: 'synthetic-me' }, true],
  // 别人的收藏夹说明不了自己收没收藏，要留成「不知道」。
  ["another user's collection", { id: 'synthetic-other' }, undefined],
  ['collection without creator', undefined, undefined],
])(
  '%s marks items collected only when the viewer created it',
  async (_name, creator, expected) => {
    jest.mocked(getCollection).mockResolvedValue({
      collection: { id: 17, title: '合成收藏夹', creator },
      status: 0,
      message: '',
    } as Awaited<ReturnType<typeof getCollection>>);
    jest.mocked(getCollectionDetail).mockResolvedValue({
      data: [{ content: { id: 'a', type: 'answer' }, created: '' }],
      paging: { is_end: true, next: '' },
    } as Awaited<ReturnType<typeof getCollectionDetail>>);
    const client = createClient();
    const host = await render(
      <QueryClientProvider client={client}>
        <CollectionDetailScreen />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(host.getByText('合成收藏夹')).toBeTruthy());
    await waitFor(() => expect(host.getByText('answer:a')).toBeTruthy());
    expect(mockDefaultCollected.get('a')).toBe(expected);
    await host.unmount();
    client.clear();
  },
);

test.each([
  ['someone else, filtering every list', 'someone-else', 'all', false],
  [
    'someone else, filtering only the home feed',
    'someone-else',
    'recommend',
    true,
  ],
  ['my own', 'synthetic-me', 'all', true],
] as const)(
  'paid answers in a collection by %s',
  async (_name, creatorId, filterScope, shown) => {
    const before = useSettingsStore.getState();
    useSettingsStore.setState({
      enableLocalFeedFilter: true,
      filterBlockPaid: true,
      filterMode: 'hide',
      filterScope,
    });
    jest.mocked(getCollection).mockResolvedValue({
      collection: { id: 17, title: '合成收藏夹', creator: { id: creatorId } },
    } as Awaited<ReturnType<typeof getCollection>>);
    jest.mocked(getCollectionDetail).mockResolvedValue({
      data: [
        { content: { id: 'paid', type: 'answer', answer_type: 'PAID' } },
        { content: { id: 'free', type: 'answer', answer_type: 'NORMAL' } },
      ],
      paging: { is_end: true },
    } as unknown as Awaited<ReturnType<typeof getCollectionDetail>>);
    const client = createClient();
    const screen = await render(
      <QueryClientProvider client={client}>
        <CollectionDetailScreen />
      </QueryClientProvider>,
    );
    await screen.findByText('合成收藏夹');
    expect(await screen.findByText('answer:free')).toBeTruthy();
    expect(screen.queryByText('answer:paid') !== null).toBe(shown);
    await screen.unmount();
    client.clear();
    useSettingsStore.setState(before, true);
  },
);

test('private collections are labelled in the meta line instead of a warning badge', async () => {
  jest.mocked(getMyCollections).mockResolvedValue({
    data: [
      { id: 17, title: '公开收藏夹', is_public: true, answer_count: 2 },
      { id: 18, title: '私密收藏夹', is_public: false, answer_count: 3 },
    ],
    paging: { is_end: true, next: '' },
  } as Awaited<ReturnType<typeof getMyCollections>>);
  const client = createClient();
  const host = await render(
    <QueryClientProvider client={client}>
      <MyCollectionsScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(host.getByText('私密收藏夹')).toBeTruthy());
  expect(host.getAllByText(/^私密 ·/)).toHaveLength(1);
  await host.unmount();
  client.clear();
});

test('native collections action matches the profile item and opens the editor', async () => {
  const client = createClient();
  const host = await render(
    <QueryClientProvider client={client}>
      <NativeGlassStackContext.Provider value>
        <MyCollectionsScreen />
      </NativeGlassStackContext.Provider>
    </QueryClientProvider>,
  );
  const options = mockNavigation.setOptions.mock.lastCall?.[0];
  expect(options.headerRight).toBeUndefined();
  const [add] = options.unstable_headerRightItems();
  expect(add.identifier).toBe(PROFILE_TRAILING_ACTION);
  await act(() => add.onPress());
  expect(host.getByText('保存收藏夹')).toBeTruthy();
  await host.unmount();
  client.clear();
});

test('从列表点进收藏夹，名称马上就有；直接打开链接时不显示假标题', async () => {
  jest.mocked(getCollection).mockReturnValue(new Promise(() => {}));
  jest.mocked(getCollectionDetail).mockReturnValue(new Promise(() => {}));
  const client = createClient();
  const list = await render(
    <QueryClientProvider client={client}>
      <MyCollectionsScreen />
    </QueryClientProvider>,
  );
  await fireEvent.press(await list.findByText('合成收藏夹'));
  expect(mockRouter.push).toHaveBeenCalledWith('/collections/17');
  await list.unmount();
  const detail = await render(
    <QueryClientProvider client={client}>
      <CollectionDetailScreen />
    </QueryClientProvider>,
  );
  expect(detail.getByText('合成收藏夹')).toBeTruthy();
  await detail.unmount();
  client.clear();

  const fresh = createClient();
  const direct = await render(
    <QueryClientProvider client={fresh}>
      <CollectionDetailScreen />
    </QueryClientProvider>,
  );
  expect(direct.getByLabelText('正在加载收藏夹')).toBeTruthy();
  expect(direct.queryByText('收藏夹内容')).toBeNull();
  await direct.unmount();
  fresh.clear();
});
