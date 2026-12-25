import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render } from '@testing-library/react-native';
import type { NativeStackNavigationOptions } from 'expo-router/native-stack';
import type { ReactNode } from 'react';
import { useState } from 'react';
import {
  type NativeSyntheticEvent,
  Platform,
  type TargetedEvent,
} from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { getSearchSuggest, searchContent } from '../src/api/zhihu';
import type { FeedItem } from '../src/api/zhihu/feed';
import SearchScreen from '../src/app/search';
import { NativeHomeNavigation } from '../src/components/home/NativeHomeNavigation';
import { useHomeTabPress } from '../src/components/home/useHomeTabPress';
import { useSettingsStore } from '../src/store/useSettingsStore';

const mockFeedItems = new Map<string, FeedItem>();

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: jest.requireActual('react-native').View,
    Text: jest.requireActual('react-native').Text,
  },
}));
jest.mock('../src/api/zhihu', () => ({
  getSearchSuggest: jest.fn(),
  searchContent: jest.fn(),
}));
const mockParent = {
  setOptions: jest.fn((_options: NativeStackNavigationOptions) => {}),
};
let mockSelected = 'index';
jest.mock('expo-router/react-navigation', () => ({
  HeaderHeightContext: jest.requireActual('react').createContext(108),
  NavigationContext: jest.requireActual('react').createContext(undefined),
  NavigationRouteContext: jest.requireActual('react').createContext(undefined),
  useNavigationState: (select: (state: unknown) => unknown) =>
    select({ routes: [{ name: mockSelected }], index: 0 }),
}));
const mockBack = jest.fn();
let mockParams: { q?: string } = {};
const mockReselect = jest.fn();
const mockTabPress = new Set<() => void>();
const mockNav = {
  getParent: () => mockParent,
  addListener: (_name: string, callback: () => void) => {
    mockTabPress.add(callback);
    return () => {
      mockTabPress.delete(callback);
    };
  },
};
jest.mock('expo-router', () => ({
  useNavigation: () => mockNav,
  Stack: { Screen: () => null },
  useRouter: () => ({ back: mockBack }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 58, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('../src/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('../src/components/Themed', () => {
  const native = jest.requireActual('react-native');
  return {
    Text: native.Text,
    View: native.View,
    useThemeColor: () => '#123456',
  };
});
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/overlays/SheetScrollView', () => ({
  SheetScrollView: jest.requireActual('react-native').ScrollView,
}));
jest.mock('../src/components/overlays/BottomSheet', () => ({
  BottomSheet: () => null,
}));
jest.mock('../src/components/FeedCard', () => ({
  FeedCard: ({ item }: { item: FeedItem }) => {
    mockFeedItems.set(item.id, item);
    return jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').Text, null, item.title);
  },
}));
jest.mock('../src/components/UserCard', () => ({ UserCard: () => null }));
jest.mock('../src/store/useSearchStore', () => ({
  useSearchStore: () => ({
    history: ['历史关键词'],
    addHistory: jest.fn(),
    clearHistory: jest.fn(),
    removeHistory: jest.fn(),
  }),
}));
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({
    data,
    renderItem,
    keyExtractor,
    ListHeaderComponent,
    ListEmptyComponent,
    ListFooterComponent,
  }: {
    data: unknown[];
    renderItem: (args: { item: unknown }) => ReactNode;
    keyExtractor: (item: unknown) => string;
    ListHeaderComponent?: ReactNode;
    ListEmptyComponent?: ReactNode;
    ListFooterComponent?: ReactNode;
  }) =>
    jest
      .requireActual('react')
      .createElement(
        jest.requireActual('react-native').View,
        null,
        ListHeaderComponent,
        data.length
          ? data.map((item) =>
              jest
                .requireActual('react')
                .createElement(
                  jest.requireActual('react').Fragment,
                  { key: keyExtractor(item) },
                  renderItem({ item }),
                ),
            )
          : ListEmptyComponent,
        ListFooterComponent,
      ),
}));

let client: QueryClient;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockFeedItems.clear();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  jest.mocked(getSearchSuggest).mockResolvedValue({ suggest: [] });
  jest
    .mocked(searchContent)
    .mockResolvedValue({ data: [], paging: { is_end: true, next: '' } });
});
afterEach(async () => {
  await act(async () => {
    await jest.runOnlyPendingTimersAsync();
  });
  client.clear();
  jest.useRealTimers();
});

const flushQueries = async () => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(350);
  });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1);
  });
};

const renderSearch = () =>
  render(
    <QueryClientProvider client={client}>
      <SearchScreen />
    </QueryClientProvider>,
  );

test('search history starts its own query immediately without waiting for input debounce', async () => {
  const host = await renderSearch();
  await fireEvent.press(host.getByText('历史关键词'));
  expect(searchContent).toHaveBeenCalledTimes(1);
  expect(searchContent).toHaveBeenLastCalledWith(
    '历史关键词',
    0,
    20,
    'general',
    expect.any(Object),
  );
});

test('search tabs expose their selection and switch the result type', async () => {
  const host = await renderSearch();
  await fireEvent.press(host.getByText('历史关键词'));
  expect(
    host.getByRole('tab', { name: '综合' }).props.accessibilityState,
  ).toEqual({ selected: true });

  await fireEvent.press(host.getByRole('tab', { name: '用户' }));
  expect(
    host.getByRole('tab', { name: '用户' }).props.accessibilityState,
  ).toEqual({ selected: true });
  expect(searchContent).toHaveBeenLastCalledWith(
    '历史关键词',
    0,
    20,
    'people',
    expect.any(Object),
  );
});

test('suggestion selection never searches the previous input prefix', async () => {
  jest
    .mocked(getSearchSuggest)
    .mockResolvedValue({ suggest: [{ query: '完整建议词' }] });
  const host = await renderSearch();
  await fireEvent.changeText(
    host.getByPlaceholderText('搜索知乎内容...'),
    '建议',
  );
  await flushQueries();
  expect(host.getByText('完整建议词')).toBeTruthy();
  await fireEvent.press(host.getByText('完整建议词'));
  expect(searchContent).toHaveBeenCalledTimes(1);
  expect(searchContent).toHaveBeenCalledWith(
    '完整建议词',
    0,
    20,
    'general',
    expect.any(Object),
  );
});

test('editing shows neither search history nor stale suggestions while waiting for new suggestions', async () => {
  jest
    .mocked(getSearchSuggest)
    .mockResolvedValue({ suggest: [{ query: '完整建议词' }] });
  const host = await renderSearch();
  const input = host.getByLabelText('搜索知乎内容');

  expect(host.getByText('历史关键词')).toBeTruthy();
  await fireEvent.changeText(input, '建议');
  expect(host.queryByText('历史关键词')).toBeNull();
  await flushQueries();
  expect(host.getByText('完整建议词')).toBeTruthy();

  await fireEvent.changeText(input, '新词');
  expect(host.queryByText('历史关键词')).toBeNull();
  expect(host.queryByText('完整建议词')).toBeNull();

  await fireEvent.press(host.getByLabelText('清空搜索'));
  expect(host.getByText('历史关键词')).toBeTruthy();
});

test('submission trims the query and a later suggestion debounce does not replace it', async () => {
  const host = await renderSearch();
  await fireEvent.changeText(
    host.getByPlaceholderText('搜索知乎内容...'),
    '  C++  ',
  );
  await fireEvent.press(host.getByText('搜索'));
  expect(searchContent).toHaveBeenCalledWith(
    'C++',
    0,
    20,
    'general',
    expect.any(Object),
  );
  await flushQueries();
  expect(searchContent).toHaveBeenCalledTimes(1);
});

test('duplicate content and unsupported search cards are excluded while question titles remain visible', async () => {
  const answer = {
    type: 'search_result' as const,
    highlight: {},
    index: 0,
    object: { id: 'a', type: 'answer', question: { title: '回答所属问题' } },
  };
  jest.mocked(searchContent).mockResolvedValue({
    data: [
      answer,
      answer,
      {
        ...answer,
        object: { id: 'ad', type: 'promotion', title: '无效视频卡片' },
      },
    ],
    paging: { is_end: true, next: '' },
  });
  const host = await renderSearch();
  await fireEvent.press(host.getByText('历史关键词'));
  await flushQueries();
  expect(host.getAllByText('回答所属问题')).toHaveLength(1);
  expect(host.queryByText('无效视频卡片')).toBeNull();
  expect(host.getByText('已加载 1 条')).toBeTruthy();
});

test('search keeps emphasis while removing other markup from results', async () => {
  jest.mocked(searchContent).mockResolvedValue({
    data: [
      {
        type: 'search_result',
        index: 0,
        highlight: {
          title:
            '<p>甲 <em>乙&#38;丙</em><br><em hidden>隐藏</em><b>丁</b></p>',
        },
        object: { id: 'a', type: 'article' },
      },
    ],
    paging: { is_end: true, next: '' },
  });
  const host = await renderSearch();
  await fireEvent.press(host.getByText('历史关键词'));
  await flushQueries();
  expect(host.getByText('甲 乙&丙 丁')).toBeVisible();
  expect(host.getByText('乙&丙')).toBeVisible();
});

test('paid search results keep the mark their card shows', async () => {
  const result = (id: string, extra: object) => ({
    type: 'search_result' as const,
    highlight: {},
    index: 0,
    object: { id, type: 'answer', question: { title: `问题${id}` }, ...extra },
  });
  jest.mocked(searchContent).mockResolvedValue({
    data: [
      result('paid', { answer_type: 'paid' }),
      result('free', { answer_type: 'normal' }),
    ],
    paging: { is_end: true, next: '' },
  });
  const host = await renderSearch();
  await fireEvent.press(host.getByText('历史关键词'));
  await flushQueries();
  expect(mockFeedItems.get('paid')?.answerType).toBe('PAID');
  expect(mockFeedItems.get('free')?.answerType).not.toBe('PAID');
});

test('search preserves the API namespace of Lens and zvideo results', async () => {
  jest.mocked(searchContent).mockResolvedValue({
    data: [
      {
        type: 'search_result',
        index: 0,
        highlight: {},
        object: { id: '2088306465639604943', type: 'video', title: 'Lens视频' },
      },
      {
        type: 'search_result',
        index: 1,
        highlight: {},
        object: {
          id: '2088306465639604944',
          type: 'zvideo',
          title: '独立视频',
        },
      },
    ],
    paging: { is_end: true, next: '' },
  });
  const host = await renderSearch();
  await fireEvent.press(host.getByText('历史关键词'));
  await flushQueries();
  expect(mockFeedItems.get('2088306465639604943')).toMatchObject({
    type: 'videos',
    videoSource: 'lens',
  });
  expect(mockFeedItems.get('2088306465639604944')).toMatchObject({
    type: 'videos',
    videoSource: 'zvideo',
  });
});

test.each(['collapse', 'hide'] as const)(
  'filters available search result content in %s mode and keeps low-vote results',
  async (filterMode) => {
    useSettingsStore.getState().updateSettings({
      enableLocalFeedFilter: true,
      filterScope: 'all',
      filterMode,
      filterShowReason: true,
      filterBlockZhihuSchool: true,
      filterBlockAdPlatform: true,
      filterBlockWeChat: true,
      filterEnableQuality: true,
      filterQualityLevel: 'strict',
      filterRegexPatterns: ['合成关键词'],
    });
    const objects = [
      {
        id: 'course',
        title: '课程结果',
        content: '<a href="https://zhihu.com/xen/market/course">课程</a>',
      },
      {
        id: 'platform',
        title: '广告结果',
        excerpt: '<a href="https://xg.zhihu.com/demo">广告</a>',
      },
      {
        id: 'wechat',
        title: '微信结果',
        excerpt: '<a href="https://mp.weixin.qq.com/demo">微信</a>',
      },
      { id: 'regex', title: '正则结果', excerpt: '合成关键词' },
      { id: 'clean', title: '低赞结果', excerpt: '普通摘要' },
    ];
    jest.mocked(searchContent).mockResolvedValue({
      data: objects.map((object, index) => ({
        type: 'search_result',
        object: { ...object, type: 'article', voteup_count: 0 },
        highlight: {},
        index,
      })),
      paging: { is_end: true, next: '' },
    });
    try {
      const host = await renderSearch();
      await fireEvent.press(host.getByText('历史关键词'));
      await flushQueries();
      expect(host.getByText('低赞结果')).toBeTruthy();
      for (const title of ['课程结果', '广告结果', '微信结果', '正则结果']) {
        expect(host.queryByText(title)).toBeNull();
      }
      if (filterMode === 'collapse') {
        await fireEvent.press(host.getByText(/已折叠 4 条/));
        expect(host.getByText('正则结果')).toBeTruthy();
      } else {
        expect(host.queryByText(/已折叠/)).toBeNull();
      }
    } finally {
      await act(async () => useSettingsStore.getState().resetSettings());
    }
  },
);

function HomeSearch({ width }: { width: number }) {
  const [active, setActive] = useState(false);
  useHomeTabPress(true, active, setActive, mockReselect);
  return (
    <QueryClientProvider client={client}>
      <NativeHomeNavigation
        active={active}
        setActive={setActive}
        width={width}
        sections={{
          tabs: ['following', 'recommend', 'hot', 'daily'],
          currentPage: 1,
          scrollX: { value: 1 } as SharedValue<number>,
          topInset: 16,
          insets: { top: 58, left: 0, right: 0, bottom: 34 },
          indicatorBgColor: '#eee',
          tintColor: '#08f',
          secondaryTextColor: '#888',
          onTabPress: jest.fn(),
        }}
      />
    </QueryClientProvider>
  );
}

test('home native search keeps submitted results after blur and restores sections on cancel', async () => {
  const event = {
    nativeEvent: { target: 1 },
  } as NativeSyntheticEvent<TargetedEvent>;
  const host = await render(<HomeSearch width={390} />);
  const header = () => mockParent.setOptions.mock.lastCall?.[0];
  const field = () => header()?.headerSearchBarOptions;
  const sections = () =>
    header()?.unstable_headerLeftItems?.({ canGoBack: false });
  expect(field()?.placement).toBe('integratedButton');
  expect(sections()).toHaveLength(1);
  await act(() => field()?.onFocus?.(event));
  expect(sections()).toHaveLength(0);
  expect(host.getByText('历史关键词')).toBeTruthy();
  await fireEvent.press(host.getByText('历史关键词'));
  expect(searchContent).toHaveBeenCalledWith(
    '历史关键词',
    0,
    20,
    'general',
    expect.any(Object),
  );
  await act(() => field()?.onBlur?.(event));
  expect(host.getByRole('tab', { name: '综合' })).toBeSelected();
  await act(() => field()?.onCancelButtonPress?.(event));
  expect(host.queryByRole('tab', { name: '综合' })).toBeNull();
  expect(sections()).toHaveLength(1);
  await host.rerender(<HomeSearch width={820} />);
  expect(field()?.placement).toBe('integrated');
  await act(() => field()?.onFocus?.(event));
  expect(host.getByText('历史关键词')).toBeTruthy();
  try {
    mockSelected = 'profile';
    await host.rerender(<HomeSearch width={820} />);
    expect(field()).toBeUndefined();
    expect(host.queryByText('历史关键词')).toBeNull();
  } finally {
    mockSelected = 'index';
  }
});

test('dismissing editing or tapping Home restores the previous feed before any refresh', async () => {
  const host = await render(<HomeSearch width={390} />);
  const header = () => mockParent.setOptions.mock.lastCall?.[0];
  const field = () => header()?.headerSearchBarOptions;
  const event = {
    nativeEvent: { target: 1 },
  } as NativeSyntheticEvent<TargetedEvent>;
  const pressHome = () =>
    act(() => {
      for (const listener of [...mockTabPress]) listener();
    });
  await act(() => field()?.onFocus?.(event));
  await act(() => field()?.onBlur?.(event));
  expect(host.queryByText('历史关键词')).toBeNull();
  await act(() => field()?.onFocus?.(event));
  await fireEvent.press(host.getByText('历史关键词'));
  const back = header()?.unstable_headerLeftItems?.({})[0];
  if (back?.type !== 'button') throw new Error('No exit button for results');
  expect(back.accessibilityLabel).toBe('退出搜索');
  await act(() => back.onPress());
  expect(host.queryByText('综合')).toBeNull();
  await act(() => field()?.onFocus?.(event));
  await fireEvent.press(host.getByText('历史关键词'));
  await pressHome();
  expect(host.queryByText('综合')).toBeNull();
  expect(header()?.unstable_headerLeftItems?.({})[0]?.type).toBe('custom');
  expect(mockReselect).not.toHaveBeenCalled();
  await pressHome();
  expect(mockReselect).toHaveBeenCalledTimes(1);
});

test('Android keeps the independent input, submit and route back controls', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  try {
    const host = await renderSearch();
    const input = host.getByPlaceholderText('搜索知乎内容...');
    await fireEvent.changeText(input, '安卓搜索');
    await fireEvent(input, 'submitEditing');
    expect(searchContent).toHaveBeenCalledWith(
      '安卓搜索',
      0,
      20,
      'general',
      expect.any(Object),
    );
    await fireEvent.press(host.getByLabelText('返回'));
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockParent.setOptions).not.toHaveBeenCalled();
    await host.unmount();
  } finally {
    platform.restore();
  }
});

test('a word tapped in an answer opens its results without raising the keyboard', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  mockParams = { q: ' 太阳公 ' };
  try {
    const host = await renderSearch();
    expect(searchContent).toHaveBeenCalledWith(
      '太阳公',
      0,
      20,
      'general',
      expect.any(Object),
    );
    const input = host.getByLabelText('搜索知乎内容');
    expect(input.props.value).toBe('太阳公');
    expect(input.props.autoFocus).toBe(false);
    await host.unmount();
  } finally {
    mockParams = {};
    platform.restore();
  }
});

test('another search link opened on the search page replaces the word and its results', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  const screen = () => (
    <QueryClientProvider client={client}>
      <SearchScreen />
    </QueryClientProvider>
  );
  mockParams = { q: '第一个词' };
  try {
    const host = await render(screen());
    mockParams = { q: '第二个词' };
    await host.rerender(screen());
    expect(host.getByLabelText('搜索知乎内容').props.value).toBe('第二个词');
    expect(searchContent).toHaveBeenLastCalledWith(
      '第二个词',
      0,
      20,
      'general',
      expect.any(Object),
    );
    // Typing afterwards is not overwritten by the link's word.
    await fireEvent.changeText(
      host.getByLabelText('搜索知乎内容'),
      '自己输入的词',
    );
    await host.rerender(screen());
    expect(host.getByLabelText('搜索知乎内容').props.value).toBe(
      '自己输入的词',
    );
    await host.unmount();
  } finally {
    mockParams = {};
    platform.restore();
  }
});
