import { act, fireEvent, render } from '@testing-library/react-native';
import { createRef, type ReactNode } from 'react';
import { type MeasureOnSuccessCallback, Text } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import {
  type ProfileListQuery,
  ProfileTabList,
  type ProfileTabListHandle,
  type ProfileTabListProps,
} from '../src/components/profile/ProfileTabList';
import { PaneEnteringContext } from '../src/features/adaptive-layout/PaneContext';
import { getRefreshProps } from './helpers/refreshControl';

interface MockListProps {
  innerViewRef: {
    current: { measure: (callback: MeasureOnSuccessCallback) => void } | null;
  };
  data: unknown[];
  renderItem: (info: { item: unknown }) => ReactNode;
  keyExtractor: (item: unknown) => string;
  onScroll: {
    onScroll: (event: { contentOffset: { y: number } }) => void;
    onBeginDrag: (event: { contentOffset: { y: number } }) => void;
    onEndDrag: (event: {
      contentOffset: { y: number };
      velocity?: { y: number };
    }) => void;
    onMomentumEnd: (event: { contentOffset: { y: number } }) => void;
  };
  onLoad: () => void;
  onContentSizeChange: (width: number, height: number) => void;
  onEndReached: () => void;
  refreshControl: ReactNode;
  contentContainerStyle: {
    paddingTop: number;
    paddingBottom: number;
    minHeight: number;
  };
  ListHeaderComponent?: ReactNode;
  ListEmptyComponent?: ReactNode;
  ListFooterComponent?: ReactNode;
}

let mockListProps: MockListProps;
const mockScrollToOffset = jest.fn();
// 和真实 FlashList 一样：还没滚动过时返回的是列表顶部留白，不是 0
let mockNativeOffset: number | null = null;
const mockMeasureContent = jest.fn<void, [MeasureOnSuccessCallback]>();

jest.mock('@shopify/flash-list', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    FlashList: react.forwardRef((props: MockListProps, ref) => {
      mockListProps = props;
      react.useImperativeHandle(ref, () => ({
        scrollToOffset: mockScrollToOffset,
        getAbsoluteLastScrollOffset: () =>
          mockNativeOffset ?? props.contentContainerStyle.paddingTop,
      }));
      react.useImperativeHandle(props.innerViewRef, () => ({
        measure: mockMeasureContent,
      }));
      return react.createElement(
        native.View,
        null,
        props.ListHeaderComponent,
        props.data.length > 0
          ? props.data.map((item) =>
              react.createElement(
                react.Fragment,
                { key: props.keyExtractor(item) },
                props.renderItem({ item }),
              ),
            )
          : props.ListEmptyComponent,
        props.ListFooterComponent,
      );
    }),
  };
});

jest.mock('react-native-reanimated', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (component: unknown) => component,
      View: native.View,
    },
    useSharedValue: (value: unknown) => react.useRef({ value }).current,
    useAnimatedScrollHandler: (handlers: unknown) => handlers,
    runOnJS: (callback: (...args: unknown[]) => unknown) => callback,
    useAnimatedStyle: (factory: () => unknown) => factory(),
    withRepeat: (animation: unknown) => animation,
    withTiming: (toValue: unknown) => toValue,
    cancelAnimation: jest.fn(),
    Easing: { linear: jest.fn() },
  };
});

jest.mock('../src/components/Themed', () => {
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Text: native.Text,
    View: native.View,
    useThemeColor: () => '#1364cc',
  };
});

jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => {
    const { View } = jest.requireActual('react-native');
    return <View testID="loading" />;
  },
}));
jest.mock('../src/components/QueryErrorView', () => ({
  QueryErrorView: ({
    message,
    onRetry,
  }: {
    message: string;
    onRetry: () => void;
  }) => {
    const react = jest.requireActual<typeof import('react')>('react');
    const native =
      jest.requireActual<typeof import('react-native')>('react-native');
    return react.createElement(
      native.Pressable,
      { onPress: onRetry },
      react.createElement(native.Text, null, message),
    );
  },
}));

function createOffsets(value = [0, 0]): SharedValue<number[]> {
  return {
    value,
    get() {
      return this.value;
    },
    set(next) {
      this.value = typeof next === 'function' ? next(this.value) : next;
    },
    addListener: jest.fn(),
    removeListener: jest.fn(),
    modify(modifier) {
      if (modifier) this.value = modifier(this.value);
    },
  };
}

function createQuery(overrides: Partial<ProfileListQuery> = {}) {
  return {
    data: [],
    isLoading: false,
    isError: false,
    isFetching: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    hasNextPage: true,
    refetch: jest.fn().mockResolvedValue(undefined),
    fetchNextPage: jest.fn().mockResolvedValue(undefined),
    refresh: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function createProps(overrides: Partial<ProfileTabListProps> = {}) {
  return {
    index: 1,
    label: '创作',
    query: createQuery(),
    headerHeight: 420,
    collapseDistance: 320,
    viewportHeight: 720,
    bottomInset: 24,
    offsets: createOffsets(),
    active: true,
    renderItem: () => null,
    keyExtractor: (item: unknown) => String(item),
    ...overrides,
  };
}

async function readyList(contentHeight = 1600) {
  await act(() => {
    mockListProps.onLoad();
    mockListProps.onContentSizeChange(390, contentHeight);
  });
}

async function scrollNative(offset: number) {
  mockNativeOffset = offset;
  await act(() => {
    mockListProps.onScroll.onScroll({ contentOffset: { y: offset } });
  });
}

beforeEach(() => {
  mockNativeOffset = null;
  jest.clearAllMocks();
  mockMeasureContent.mockReset();
});

test('initial profile loading leaves the list empty until member details arrive', async () => {
  const props = createProps({
    query: createQuery({ isLoading: true }),
    hideInitialLoadingIndicator: true,
  });
  const host = await render(<ProfileTabList {...props} />);
  expect(mockListProps.ListEmptyComponent).toBeNull();
  await host.rerender(
    <ProfileTabList {...props} hideInitialLoadingIndicator={false} />,
  );
  expect(mockListProps.ListEmptyComponent).not.toBeNull();
});

test('cached cards wait for the first measured header before mounting', async () => {
  const props = createProps({
    headerHeight: 0,
    collapseDistance: 0,
    query: createQuery({ data: ['cached-card'] }),
    renderItem: () => <Text>已缓存的卡片</Text>,
  });
  const host = await render(<ProfileTabList {...props} />);
  expect(host.queryByText('已缓存的卡片')).toBeNull();
  await host.rerender(
    <ProfileTabList {...props} headerHeight={420} collapseDistance={320} />,
  );
  expect(host.getByText('已缓存的卡片')).toBeVisible();
  expect(mockListProps.contentContainerStyle.paddingTop).toBe(420);
});

test('while the page slides in only the selected tab builds its list', async () => {
  jest.useFakeTimers();
  try {
    const cached = createQuery({ data: ['cached-card'] });
    const tabs = (entering: boolean, selected = 0) => (
      <PaneEnteringContext.Provider value={entering}>
        {['动态', '回答', '文章'].map((label, index) => (
          <ProfileTabList
            key={label}
            {...createProps({ index, label, query: cached })}
            active={index === selected}
            renderItem={() => <Text>{label}的卡片</Text>}
          />
        ))}
      </PaneEnteringContext.Provider>
    );
    const host = await render(tabs(true));
    await act(async () => jest.advanceTimersByTime(5000));
    expect(host.getByText('动态的卡片')).toBeVisible();
    expect(host.queryByText('回答的卡片')).toBeNull();
    // 滑到一半就切标签，切到的那个马上要有内容。
    await host.rerender(tabs(true, 2));
    expect(host.getByText('文章的卡片')).toBeVisible();
    expect(host.getByText('动态的卡片')).toBeVisible();
    expect(host.queryByText('回答的卡片')).toBeNull();
    await host.rerender(tabs(false, 2));
    await act(async () => jest.advanceTimersByTime(5000));
    expect(host.getByText('回答的卡片')).toBeVisible();
  } finally {
    jest.useRealTimers();
  }
});

test('a tab built after the slide still applies the scroll requested before it', async () => {
  jest.useFakeTimers();
  try {
    const ref = createRef<ProfileTabListHandle>();
    const props = createProps({ active: false });
    const tab = (entering: boolean) => (
      <PaneEnteringContext.Provider value={entering}>
        <ProfileTabList {...props} ref={ref} />
      </PaneEnteringContext.Provider>
    );
    const host = await render(tab(true));
    await act(() => ref.current?.scrollToOffset(280));
    await host.rerender(tab(false));
    await act(async () => jest.advanceTimersByTime(5000));
    await readyList();
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: 280,
      animated: false,
    });
  } finally {
    jest.useRealTimers();
  }
});

test('restores an unmeasured tab after load without losing the request to initial native zero', async () => {
  const ref = createRef<ProfileTabListHandle>();
  const props = createProps();
  await render(<ProfileTabList {...props} ref={ref} />);
  await act(() => ref.current?.scrollToOffset(280));
  await scrollNative(0);
  expect(props.offsets.value[1]).toBe(0);
  expect(mockScrollToOffset).not.toHaveBeenCalled();

  await readyList();
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 280,
    animated: false,
  });
  await scrollNative(0);
  mockScrollToOffset.mockClear();
  await act(() => mockListProps.onContentSizeChange(390, 1700));
  expect(mockScrollToOffset).toHaveBeenCalledWith({
    offset: 280,
    animated: false,
  });

  await scrollNative(280);
  expect(props.offsets.value[1]).toBe(280);
  mockScrollToOffset.mockClear();
  await act(() => mockListProps.onContentSizeChange(390, 1800));
  expect(mockScrollToOffset).not.toHaveBeenCalled();
});

test('keeps retrying a sync request whose target was pre-written to shared offsets until native confirms it', async () => {
  const ref = createRef<ProfileTabListHandle>();
  // 切 tab 时页面先把收起目标写进共享偏移，让头部立即收起；原生列表其实还在 0
  const props = createProps({ offsets: createOffsets([0, 280]) });
  await render(<ProfileTabList {...props} ref={ref} />);
  await readyList();
  await act(() => ref.current?.scrollToOffset(280));
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 280,
    animated: false,
  });

  // 原生没有执行这次滚动，也没有发事件；之后的布局变化应当重试
  mockScrollToOffset.mockClear();
  await act(() => mockListProps.onContentSizeChange(390, 1700));
  expect(mockScrollToOffset).toHaveBeenCalledWith({
    offset: 280,
    animated: false,
  });

  await scrollNative(280);
  mockScrollToOffset.mockClear();
  await act(() => mockListProps.onContentSizeChange(390, 1800));
  expect(mockScrollToOffset).not.toHaveBeenCalled();
});

test('only records real intermediate native offsets during animated scrolling', async () => {
  const ref = createRef<ProfileTabListHandle>();
  const props = createProps();
  await render(<ProfileTabList {...props} ref={ref} />);
  await readyList();
  await scrollNative(600);
  await act(() => ref.current?.scrollToOffset(0, true));
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 0,
    animated: true,
  });
  expect(props.offsets.value[1]).toBe(600);
  await scrollNative(240);
  expect(props.offsets.value[1]).toBe(240);
  await scrollNative(0);
  expect(props.offsets.value[1]).toBe(0);
});

test('preserves deep content position when the measured header height changes', async () => {
  const props = createProps();
  const host = await render(<ProfileTabList {...props} />);
  await readyList(2000);
  await scrollNative(820);
  await host.rerender(
    <ProfileTabList {...props} headerHeight={580} collapseDistance={480} />,
  );
  // A request using the old native content size could clamp too early.
  expect(mockScrollToOffset).not.toHaveBeenCalled();
  await act(() => mockListProps.onContentSizeChange(390, 2160));
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 980,
    animated: false,
  });
  expect(props.offsets.value[1]).toBe(820);
  await scrollNative(980);
  expect(props.offsets.value[1]).toBe(980);
});

test('resizes a pending request rather than a stale initial native offset', async () => {
  const ref = createRef<ProfileTabListHandle>();
  const props = createProps();
  const host = await render(<ProfileTabList {...props} ref={ref} />);
  await act(() => ref.current?.scrollToOffset(160));
  await scrollNative(0);
  await host.rerender(
    <ProfileTabList
      {...props}
      ref={ref}
      headerHeight={580}
      collapseDistance={480}
    />,
  );
  await readyList(2160);
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 240,
    animated: false,
  });
});

test('restores after geometry changes even when native content height stays unchanged', async () => {
  const props = createProps();
  const host = await render(<ProfileTabList {...props} />);
  await readyList(1040);
  await scrollNative(160);
  mockMeasureContent.mockImplementation((complete) => {
    complete(0, 0, 390, 1040, 0, 0);
  });

  // A larger header and a shorter viewport keep this short list at 1040px.
  // RN therefore has no content-size change event to send after this commit.
  await host.rerender(
    <ProfileTabList
      {...props}
      headerHeight={460}
      collapseDistance={360}
      viewportHeight={680}
    />,
  );
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 180,
    animated: false,
  });
  expect(props.offsets.value[1]).toBe(160);
  await scrollNative(180);
  expect(props.offsets.value[1]).toBe(180);
});

test('the first header measurement preserves an unloaded absolute scroll request', async () => {
  const ref = createRef<ProfileTabListHandle>();
  const props = createProps({ headerHeight: 0, collapseDistance: 0 });
  const host = await render(<ProfileTabList {...props} ref={ref} />);
  await act(() => ref.current?.scrollToOffset(160));
  await host.rerender(
    <ProfileTabList
      {...props}
      ref={ref}
      headerHeight={420}
      collapseDistance={320}
    />,
  );
  await scrollNative(0);
  await readyList();
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 160,
    animated: false,
  });
});

test('ignores a native content measurement from an obsolete header geometry', async () => {
  const props = createProps();
  const host = await render(<ProfileTabList {...props} />);
  await readyList(2000);
  await scrollNative(820);
  const callbacks: MeasureOnSuccessCallback[] = [];
  mockMeasureContent.mockImplementation((complete) => {
    callbacks.push(complete);
  });
  await host.rerender(
    <ProfileTabList {...props} headerHeight={580} collapseDistance={480} />,
  );
  await host.rerender(
    <ProfileTabList {...props} headerHeight={500} collapseDistance={400} />,
  );
  expect(callbacks).toHaveLength(2);
  await act(() => callbacks[0](0, 0, 390, 2160, 0, 0));
  expect(mockScrollToOffset).not.toHaveBeenCalled();
  await act(() => callbacks[1](0, 0, 390, 2080, 0, 0));
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 900,
    animated: false,
  });
});

test('allows an empty list to collapse and clamps requests to real available content', async () => {
  const ref = createRef<ProfileTabListHandle>();
  const props = createProps();
  await render(<ProfileTabList {...props} ref={ref} />);
  expect(mockListProps.contentContainerStyle).toEqual({
    paddingTop: 420,
    paddingBottom: 24,
    minHeight: 1040,
  });
  await readyList(1040);
  await act(() => ref.current?.scrollToOffset(320));
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 320,
    animated: false,
  });
  await scrollNative(320);
  await act(() => ref.current?.scrollToOffset(900));
  expect(mockScrollToOffset).toHaveBeenLastCalledWith({
    offset: 320,
    animated: false,
  });
});

test.each([
  ['还在加载', { isLoading: true }],
  ['没有内容', {}],
])(
  'an empty tab that is %s follows the header without waiting for onLoad',
  async (_name, state) => {
    // FlashList 只在第一批卡片排好后触发 onLoad，列表为空时永远等不到
    const ref = createRef<ProfileTabListHandle>();
    const props = createProps({ query: createQuery({ data: [], ...state }) });
    await render(<ProfileTabList {...props} ref={ref} />);
    await act(() => mockListProps.onContentSizeChange(390, 1040));
    await act(() => ref.current?.scrollToOffset(320));
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: 320,
      animated: false,
    });
  },
);

test('new user dragging cancels a pending restore', async () => {
  const ref = createRef<ProfileTabListHandle>();
  await render(<ProfileTabList {...createProps()} ref={ref} />);
  await act(() => ref.current?.scrollToOffset(280));
  await act(() =>
    mockListProps.onScroll.onBeginDrag({ contentOffset: { y: 0 } }),
  );
  await readyList();
  expect(mockScrollToOffset).not.toHaveBeenCalled();
});

test('background pages and failed next pages cannot automatically fetch', async () => {
  const query = createQuery();
  const props = createProps({ active: false, query });
  const host = await render(<ProfileTabList {...props} />);
  await act(() => mockListProps.onEndReached());
  expect(query.fetchNextPage).not.toHaveBeenCalled();
  await host.rerender(
    <ProfileTabList
      {...props}
      active
      query={{ ...query, isFetchNextPageError: true }}
    />,
  );
  await act(() => mockListProps.onEndReached());
  expect(query.fetchNextPage).not.toHaveBeenCalled();
});

test('explicit next-page retry retains content and only submits once', async () => {
  let finish: () => void = () => {};
  const fetchNextPage = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const query = createQuery({
    data: ['one'],
    isFetchNextPageError: true,
    fetchNextPage,
  });
  const host = await render(<ProfileTabList {...createProps({ query })} />);
  await fireEvent.press(host.getByText('重新加载'));
  await fireEvent.press(host.getByText('重新加载'));
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
  await act(() => finish());
});

test('refresh stays visible through query reset and blocks pagination until settled', async () => {
  let finish: () => void = () => {};
  const refresh = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const query = createQuery({ data: ['one'], refresh });
  const props = createProps({ query });
  const host = await render(<ProfileTabList {...props} />);
  await act(() => {
    getRefreshProps(mockListProps.refreshControl).onRefresh?.();
    mockListProps.onEndReached();
  });
  expect(query.fetchNextPage).not.toHaveBeenCalled();
  expect(getRefreshProps(mockListProps.refreshControl).refreshing).toBe(true);
  await host.rerender(
    <ProfileTabList
      {...props}
      query={{ ...query, data: [], isLoading: true }}
    />,
  );
  expect(getRefreshProps(mockListProps.refreshControl).refreshing).toBe(true);
  await act(() => finish());
  expect(getRefreshProps(mockListProps.refreshControl).refreshing).toBe(false);
});

test('end-reached while busy records pending intent and resumes when idle', async () => {
  const fetchNextPage = jest.fn().mockResolvedValue(undefined);
  const query = createQuery({ data: ['one'], isFetching: true, fetchNextPage });
  const props = createProps({ query });
  const host = await render(<ProfileTabList {...props} />);

  await act(() => {
    mockListProps.onEndReached();
  });
  expect(fetchNextPage).not.toHaveBeenCalled();

  await host.rerender(
    <ProfileTabList {...props} query={{ ...query, isFetching: false }} />,
  );
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
});

test('custom empty state is shown only after loading and errors are handled', async () => {
  const props = createProps({
    emptyState: <Text>登录后查看我赞同过的回答</Text>,
  });
  const host = await render(<ProfileTabList {...props} />);
  expect(host.getByText('登录后查看我赞同过的回答')).toBeTruthy();
  expect(host.queryByText('暂无创作内容')).toBeNull();

  await host.rerender(
    <ProfileTabList {...props} query={createQuery({ isLoading: true })} />,
  );
  expect(host.queryByText('登录后查看我赞同过的回答')).toBeNull();
  await host.rerender(
    <ProfileTabList {...props} query={createQuery({ isError: true })} />,
  );
  expect(host.getByText('创作加载失败')).toBeTruthy();
  expect(host.queryByText('登录后查看我赞同过的回答')).toBeNull();

  await host.rerender(
    <ProfileTabList {...props} query={createQuery({ data: ['one'] })} />,
  );
  expect(host.queryByText('登录后查看我赞同过的回答')).toBeNull();
  await host.rerender(<ProfileTabList {...props} emptyState={undefined} />);
  expect(host.getByText('暂无创作内容')).toBeTruthy();
});

test('shows manual load more button when page has no displayable items but has next page', async () => {
  const fetchNextPage = jest.fn().mockResolvedValue(undefined);
  const props: ProfileTabListProps = {
    index: 0,
    label: '创作',
    query: createQuery({
      data: [],
      pageCount: 1,
      hasNextPage: true,
      fetchNextPage,
    }),
    headerHeight: 200,
    collapseDistance: 100,
    viewportHeight: 600,
    bottomInset: 20,
    offsets: createOffsets(),
    active: true,
    renderItem: () => null,
    keyExtractor: () => 'key',
  };

  const host = await render(<ProfileTabList {...props} />);
  expect(host.getByText('暂无已解析内容，但仍有后续数据')).toBeTruthy();
  const loadMoreBtn = host.getByRole('button', { name: '继续加载下一页' });
  expect(loadMoreBtn).toBeTruthy();

  await fireEvent.press(loadMoreBtn);
  expect(fetchNextPage).toHaveBeenCalledTimes(1);

  // When next page fetch is in flight, button is replaced with loading indicator
  await host.rerender(
    <ProfileTabList
      {...props}
      query={{
        ...props.query,
        isFetchingNextPage: true,
      }}
    />,
  );
  expect(host.queryByRole('button', { name: '继续加载下一页' })).toBeNull();
});

test('measures content and applies pending scroll on becoming active', async () => {
  mockMeasureContent.mockClear();
  const offsets = createOffsets([0, 0]);
  const props: ProfileTabListProps = {
    index: 1,
    label: '回答',
    query: createQuery({ data: ['one'] }),
    headerHeight: 200,
    collapseDistance: 100,
    viewportHeight: 600,
    bottomInset: 20,
    offsets,
    active: false,
    renderItem: () => null,
    keyExtractor: () => 'key',
  };

  const host = await render(<ProfileTabList {...props} />);
  expect(mockMeasureContent).not.toHaveBeenCalled();

  // Tab switches to active
  await host.rerender(<ProfileTabList {...props} active={true} />);
  await act(async () => {
    mockListProps.onLoad();
  });
  expect(mockMeasureContent).toHaveBeenCalled();
});

test('only the visible tab spins while loading', async () => {
  // 没打开过的标签一直算加载中，看不见的加载圈会让整页不停重画
  const props = createProps({ query: createQuery({ isLoading: true }) });
  const host = await render(<ProfileTabList {...props} active={false} />);
  expect(host.queryByTestId('loading')).toBeNull();
  await host.rerender(<ProfileTabList {...props} active />);
  expect(host.getByTestId('loading')).toBeTruthy();
});

describe('settling a half collapsed header', () => {
  const { collapseDistance } = createProps();

  async function drag(from: number, to: number, velocity = 0) {
    await scrollNative(from);
    await act(() =>
      mockListProps.onScroll.onBeginDrag({ contentOffset: { y: from } }),
    );
    await scrollNative(to);
    mockScrollToOffset.mockClear();
    await act(() =>
      mockListProps.onScroll.onEndDrag({
        contentOffset: { y: to },
        velocity: { y: velocity },
      }),
    );
  }

  beforeEach(async () => {
    await render(<ProfileTabList {...createProps()} />);
    await readyList();
  });

  test('finishes in the direction the reader was moving', async () => {
    await drag(0, collapseDistance * 0.5);
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: collapseDistance,
      animated: true,
    });
    await drag(collapseDistance, collapseDistance * 0.8);
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: collapseDistance * 0.35,
      animated: true,
    });
  });

  test('左右滑时手指往上下偏了一点，头部回到原处，不会自己收起或弹出一大截', async () => {
    await drag(collapseDistance, collapseDistance - 20);
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: collapseDistance,
      animated: true,
    });
    await drag(collapseDistance * 0.35, collapseDistance * 0.35 + 20);
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: collapseDistance * 0.35,
      animated: true,
    });
  });

  test('waits for a fling to finish', async () => {
    await drag(0, collapseDistance * 0.7, 2);
    expect(mockScrollToOffset).not.toHaveBeenCalled();
    await act(() =>
      mockListProps.onScroll.onMomentumEnd({
        contentOffset: { y: collapseDistance * 0.7 },
      }),
    );
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: collapseDistance,
      animated: true,
    });
  });

  test('follows the last turn of the finger, not where the drag began', async () => {
    await scrollNative(0);
    await act(() =>
      mockListProps.onScroll.onBeginDrag({ contentOffset: { y: 0 } }),
    );
    await scrollNative(collapseDistance * 0.9);
    await scrollNative(collapseDistance * 0.6);
    await act(() =>
      mockListProps.onScroll.onEndDrag({
        contentOffset: { y: collapseDistance * 0.6 },
        velocity: { y: 0 },
      }),
    );
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: collapseDistance * 0.35,
      animated: true,
    });
  });

  test('never scrolls against a finger that is down again', async () => {
    // Android 在手指按下、取消上一段滚动时会补发一次 momentumEnd
    await drag(0, collapseDistance * 0.5);
    await scrollNative(collapseDistance * 0.6);
    mockScrollToOffset.mockClear();
    await act(() => {
      const contentOffset = { y: collapseDistance * 0.6 };
      mockListProps.onScroll.onBeginDrag({ contentOffset });
      mockListProps.onScroll.onMomentumEnd({ contentOffset });
    });
    expect(mockScrollToOffset).not.toHaveBeenCalled();
  });

  test('leaves the list alone while only the cover moves or once collapsed', async () => {
    for (const y of [
      collapseDistance * 0.2,
      collapseDistance * 0.35,
      collapseDistance,
      collapseDistance + 400,
    ]) {
      await drag(0, y);
      expect(mockScrollToOffset).not.toHaveBeenCalled();
    }
  });
});

test('a header taller than the screen can rest anywhere while it is read', async () => {
  // 展开的长简介超过一屏，松手就收走会读不完
  const props = createProps({
    headerHeight: 1340,
    collapseDistance: 1204,
    viewportHeight: 760,
  });
  await render(<ProfileTabList {...props} />);
  await readyList(4000);
  await scrollNative(0);
  await act(() =>
    mockListProps.onScroll.onBeginDrag({ contentOffset: { y: 0 } }),
  );
  await scrollNative(600);
  mockScrollToOffset.mockClear();
  await act(() =>
    mockListProps.onScroll.onEndDrag({
      contentOffset: { y: 600 },
      velocity: { y: 0 },
    }),
  );
  expect(mockScrollToOffset).not.toHaveBeenCalled();
});

test('a page without a fading header leaves it wherever the finger stops', async () => {
  const ref = createRef<ProfileTabListHandle>();
  const props = createProps({ settleHeader: false });
  await render(<ProfileTabList {...props} ref={ref} />);
  await readyList();
  const halfway = props.collapseDistance * 0.6;
  await scrollNative(halfway);
  mockScrollToOffset.mockClear();
  await act(() =>
    mockListProps.onScroll.onEndDrag({
      contentOffset: { y: halfway },
      velocity: { y: 0 },
    }),
  );
  expect(mockScrollToOffset).not.toHaveBeenCalled();
  expect(ref.current?.getRestingOffset()).toBe(halfway);
});

test('reports where a moving header will rest, for the tab being opened', async () => {
  const ref = createRef<ProfileTabListHandle>();
  const props = createProps();
  await render(<ProfileTabList {...props} ref={ref} />);
  await readyList();
  await scrollNative(props.collapseDistance * 0.2);
  expect(ref.current?.getRestingOffset()).toBe(props.collapseDistance * 0.2);
  await scrollNative(props.collapseDistance * 0.6);
  expect(ref.current?.getRestingOffset()).toBe(props.collapseDistance);
  await scrollNative(900);
  expect(ref.current?.getRestingOffset()).toBe(900);
});

test('retries a dropped scroll whose target equals the header height', async () => {
  const ref = createRef<ProfileTabListHandle>();
  await render(<ProfileTabList {...createProps()} ref={ref} />);
  await act(() => mockListProps.onContentSizeChange(390, 1600));
  await act(() => ref.current?.scrollToOffset(420));
  mockScrollToOffset.mockClear();
  await act(() => mockListProps.onContentSizeChange(390, 1700));
  expect(mockScrollToOffset).toHaveBeenCalledWith({
    offset: 420,
    animated: false,
  });
});
