import { act, render as renderScreen } from '@testing-library/react-native';
import React from 'react';
import type { LayoutChangeEvent } from 'react-native';
import AnswerDetailScreen from '../src/app/answer/[id]';
import { PaneContext } from '../src/features/adaptive-layout/PaneContext';
import type { AnswerReadSession } from '../src/hooks/useAnswerDetailRead';
import { useAnswerHeaderState } from '../src/hooks/useAnswerHeaderState';

interface PagerProps {
  children?: React.ReactNode;
  initialPage: number;
  scrollEnabled: boolean;
  onLayout: (event: LayoutChangeEvent) => void;
  onPageSelected: (event: { nativeEvent: { position: number } }) => void;
  onPageScrollStateChanged: (event: {
    nativeEvent: { pageScrollState: string };
  }) => void;
  onPageScroll: (event: {
    nativeEvent: { position: number; offset: number };
  }) => void;
}

interface AnswerProps {
  id: string;
  readSession?: AnswerReadSession;
  endorsementSource?: {
    answerId: string;
    sessionVersion: number;
    endorsements: readonly unknown[];
  };
  questionId?: string;
  initialTitle?: string;
  isFocused: boolean;
  isPreloading: boolean;
  onHeaderScroll?: (
    id: string,
    offset: number,
    collapseOffset: number,
    maxScroll: number,
    scrolling: boolean,
  ) => void;
  scopeVersion?: number;
  activeScopeVersion?: { value: number };
}

interface HeaderProps {
  title?: string;
  onTitlePress?: () => void;
  collapsed: boolean;
  floatingActions?: boolean;
  author?: { name: string };
  progress: { value: number };
  onMore?: () => void;
}

interface HeaderMenuProps {
  visible: boolean;
  onClose: () => void;
  type: string;
  data: { id: string | number; title?: string; author?: string } | null;
}

let mockParams: {
  pagedId?: string;
  id: string;
  questionId?: string;
  sortBy: string;
  readingMode?: string;
  title?: string;
  answerScene?: string;
  memberId?: string;
  memberSort?: string;
};
let mockReadingMode: 'detail' | 'preview-list' = 'detail';
let mockSessionVersion = 1;
const mockPreviewProps = jest.fn();
let mockPages:
  | {
      data: {
        id: string;
        question?: { id: string };
        endorsements?: unknown[];
      }[];
    }[]
  | undefined;
let mockFilteredIds: ReadonlySet<string> = new Set();
let mockHasNextPage = false;
let mockFetchingNextPage = false;
let mockFetchFailed = false;
const mockRefetchList = jest.fn();
const mockAnswerQuestions = new Map<string, { id: string; title: string }>();
const mockUnavailableAnswers = new Set<string>();
const mockPausedAnswers = new Set<string>();
const mockPagerSource = jest.fn();
let mockPagerProps: PagerProps;
let mockPagerMounts: number;
let mockHeaderProps: HeaderProps;
let mockHeaderMenuProps: HeaderMenuProps;
const mockAnswerProps = new Map<string, AnswerProps>();
const mockAnswerMounts = new Map<string, number>();
const mockHeaderReports: (() => void)[] = [];
let mockDeferHeaderReports = false;
const mockSetPage = jest.fn();
const mockSetParams = jest.fn();
const mockFetchNextPage = jest.fn();
const mockNavigation = { setParams: mockSetParams };
const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
};
const mockQueryClient = { prefetchQuery: jest.fn(), getQueryData: jest.fn() };
const originalRequestIdleCallback = Object.getOwnPropertyDescriptor(
  globalThis,
  'requestIdleCallback',
);
const originalCancelIdleCallback = Object.getOwnPropertyDescriptor(
  globalThis,
  'cancelIdleCallback',
);

jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: readonly unknown[] }) => ({
    data: mockUnavailableAnswers.has(String(queryKey[1]))
      ? undefined
      : {
          id: String(queryKey[1]),
          question: mockAnswerQuestions.get(String(queryKey[1])) || {
            id: mockParams.questionId,
            title: '问题',
          },
          author: { name: `作者 ${queryKey[1]}` },
        },
    isLoading:
      mockUnavailableAnswers.has(String(queryKey[1])) &&
      !mockPausedAnswers.has(String(queryKey[1])),
    isPending: mockUnavailableAnswers.has(String(queryKey[1])),
    isPaused: mockPausedAnswers.has(String(queryKey[1])),
  }),
  useQueryClient: () => mockQueryClient,
}));
jest.mock('../src/hooks/useActiveScreen', () => ({
  useActiveScreen: () => true,
}));
jest.mock('../src/hooks/useAnswerPagerSource', () => ({
  useAnswerPagerSource: (options: {
    initialId: string;
    questionId?: string | number;
    sortBy: string;
    context: { scene: string; memberId?: string; memberSort?: string };
  }) => {
    mockPagerSource(options);
    const { questionId, sortBy, context } = options;
    return {
      data: mockPages ? { pages: mockPages } : undefined,
      fetchNextPage: mockFetchNextPage,
      hasNextPage: mockHasNextPage,
      isFetchingNextPage: mockFetchingNextPage,
      isFetchNextPageError: mockFetchFailed,
      isError: mockFetchFailed,
      isFetching: mockFetchingNextPage,
      refetch: mockRefetchList,
      filteredIds: mockFilteredIds,
      isQuestionSource: context.scene !== 'profile_answer',
      sessionVersion: mockSessionVersion,
      pagerKey: JSON.stringify([
        mockSessionVersion,
        context.scene,
        context.scene === 'profile_answer' ? context.memberId : questionId,
        context.scene === 'profile_answer' ? context.memberSort : sortBy,
      ]),
    };
  },
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
  useNavigation: () => mockNavigation,
  Stack: { Screen: () => null },
}));
jest.mock('react-native-pager-view', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: react.forwardRef((props: PagerProps, ref) => {
      mockPagerProps = props;
      react.useImperativeHandle(ref, () => ({
        setPageWithoutAnimation: mockSetPage,
      }));
      react.useEffect(() => {
        mockPagerMounts += 1;
      }, []);
      return react.createElement(native.View, null, props.children);
    }),
  };
});
jest.mock('../src/components/AnswerDetailView', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AnswerDetailView: (props: AnswerProps) => {
      mockAnswerProps.set(props.id, props);
      react.useEffect(() => {
        mockAnswerMounts.set(
          props.id,
          (mockAnswerMounts.get(props.id) ?? 0) + 1,
        );
      }, [props.id]);
      return react.createElement(native.Text, null, props.id);
    },
  };
});
jest.mock('../src/components/AnswerPreviewList', () => ({
  AnswerPreviewList: (props: {
    answerId: string;
    questionId?: string;
    title?: string;
  }) => {
    mockPreviewProps(props);
    return jest
      .requireActual<typeof import('react')>('react')
      .createElement(
        jest.requireActual<typeof import('react-native')>('react-native').Text,
        { testID: 'answer-preview-list' },
        props.answerId,
      );
  },
}));
jest.mock('../src/components/DetailNavigationHeader', () => ({
  DetailNavigationHeader: (props: HeaderProps) => {
    mockHeaderProps = props;
    return null;
  },
}));
jest.mock('../src/components/ShareMenu', () => ({
  ShareMenu: (props: HeaderMenuProps) => {
    mockHeaderMenuProps = props;
    return null;
  },
}));
jest.mock('../src/api/client', () => ({
  __esModule: true,
  default: {},
  hasAuthenticationCookie: () => true,
}));
jest.mock('../src/api/zhihu', () => ({ getAnswer: jest.fn() }));
jest.mock('../src/api/zhihu/history', () => ({ recordReadHistory: jest.fn() }));
jest.mock('../src/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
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
  BouncyButton:
    jest.requireActual<typeof import('react-native')>('react-native').Pressable,
}));
jest.mock('../src/store/useSettingsStore', () => ({
  useSettingsStore: Object.assign(
    (
      selector: (state: {
        enableBrowseHistory: boolean;
        answerReadingMode: string;
      }) => unknown,
    ) =>
      selector({
        enableBrowseHistory: false,
        answerReadingMode: mockReadingMode,
      }),
    {
      getState: () => ({
        primaryColor: null,
        readingBackground: 'default',
        textContrast: 'standard',
        surfaceStyle: 'layered',
      }),
    },
  ),
}));
jest.mock('../src/store/useAuthStore', () => ({
  getAuthSessionVersion: () => mockSessionVersion,
  useAuthStore: (selector: (state: { cookies: string }) => unknown) =>
    selector({ cookies: 'z_c0=synthetic-session' }),
}));
jest.mock('../src/features/rich-content', () => ({
  ANSWER_PRELOAD_RADIUS: jest.requireActual(
    '../src/features/rich-content/queryPolicy',
  ).ANSWER_PRELOAD_RADIUS,
  getNeighborAnswerIds: () => [],
  RICH_CONTENT_STALE_TIME: 300_000,
}));
jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0 }),
}));
jest.mock('react-native-worklets', () => ({
  runOnUISync: <T>(worklet: () => T) => worklet(),
}));
jest.mock('react-native-reanimated', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View: native.View },
    SharedTransition: { duration: () => ({}) },
    Extrapolate: { CLAMP: 'clamp' },
    interpolate: () => 1,
    runOnJS:
      <Args extends unknown[]>(callback: (...args: Args) => void) =>
      (...args: Args) => {
        if (mockDeferHeaderReports) {
          mockHeaderReports.push(() => callback(...args));
        } else {
          callback(...args);
        }
      },
    useSharedValue: <T>(value: T) => react.useRef({ value }).current,
    useAnimatedStyle: (style: () => object) => style(),
  };
});

function setList(ids: string[]): void {
  mockPages = [{ data: ids.map((id) => ({ id })) }];
}

/** 左右的回答隔一会儿挂一篇，等它们都挂上。 */
async function settleNeighbors() {
  for (let index = 0; index < 5; index++) {
    await act(() => jest.advanceTimersByTime(300));
  }
}

async function render(element: React.ReactElement) {
  const host = await renderScreen(element);
  await settleNeighbors();
  return {
    ...host,
    rerender: async (next: React.ReactElement) => {
      await host.rerender(next);
      await settleNeighbors();
    },
  };
}

async function selectPage(position: number, props = mockPagerProps) {
  await act(() => props.onPageSelected({ nativeEvent: { position } }));
  await settleNeighbors();
}

async function startDrag() {
  await scrollState('dragging');
}

async function scrollState(pageScrollState: string, props = mockPagerProps) {
  await act(() =>
    props.onPageScrollStateChanged({
      nativeEvent: { pageScrollState },
    }),
  );
}

async function scrollPage(position: number, offset: number) {
  await act(() =>
    mockPagerProps.onPageScroll({ nativeEvent: { position, offset } }),
  );
}

async function scrollAnswer(
  id: string,
  offset: number,
  {
    props = mockAnswerProps.get(id),
    collapseOffset = 80,
    maxScroll = 1000,
    scrolling = true,
  }: {
    props?: AnswerProps;
    collapseOffset?: number;
    maxScroll?: number;
    scrolling?: boolean;
  } = {},
) {
  expect(props?.onHeaderScroll).toBeDefined();
  await act(() =>
    props?.onHeaderScroll?.(id, offset, collapseOffset, maxScroll, scrolling),
  );
}

async function revealHeader(id: string, props = mockAnswerProps.get(id)) {
  await scrollAnswer(id, 400, { props });
  await scrollAnswer(id, 320, { props });
}

async function openHeaderMenu() {
  expect(mockHeaderProps.onMore).toBeDefined();
  await act(() => mockHeaderProps.onMore?.());
}

function renderedAnswerIds(): string[] {
  // 离得远的页面还没有内容，从页面自己的 key 取编号（toArray 会加前缀）。
  return React.Children.toArray(mockPagerProps.children).flatMap((child) =>
    React.isValidElement(child) ? [String(child.key).replace(/^\.\$/, '')] : [],
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  mockReadingMode = 'detail';
  mockSessionVersion = 1;
  jest.clearAllMocks();
  mockSetPage.mockReset();
  mockParams = {
    id: '42',
    questionId: '7',
    sortBy: 'default',
    answerScene: 'question_feed',
  };
  mockPages = undefined;
  mockFilteredIds = new Set();
  mockHasNextPage = false;
  mockFetchingNextPage = false;
  mockFetchFailed = false;
  mockPagerMounts = 0;
  mockHeaderProps = { collapsed: false, progress: { value: 0 } };
  mockHeaderMenuProps = {
    visible: false,
    onClose: jest.fn(),
    type: 'question',
    data: null,
  };
  mockAnswerQuestions.clear();
  mockUnavailableAnswers.clear();
  mockPausedAnswers.clear();
  mockAnswerProps.clear();
  mockAnswerMounts.clear();
  mockHeaderReports.length = 0;
  mockDeferHeaderReports = false;
  Object.defineProperty(globalThis, 'requestIdleCallback', {
    configurable: true,
    value: jest.fn(() => 1),
  });
  Object.defineProperty(globalThis, 'cancelIdleCallback', {
    configurable: true,
    value: jest.fn(),
  });
});

afterEach(() => {
  jest.useRealTimers();
  if (originalRequestIdleCallback) {
    Object.defineProperty(
      globalThis,
      'requestIdleCallback',
      originalRequestIdleCallback,
    );
  } else Reflect.deleteProperty(globalThis, 'requestIdleCallback');
  if (originalCancelIdleCallback) {
    Object.defineProperty(
      globalThis,
      'cancelIdleCallback',
      originalCancelIdleCallback,
    );
  } else Reflect.deleteProperty(globalThis, 'cancelIdleCallback');
});

describe('answer pager list transitions', () => {
  it('shares a reading session across pager children and replaces it on account change', async () => {
    mockPages = [{ data: [{ id: '42' }, { id: '11' }] }];
    const page = await render(React.createElement(AnswerDetailScreen));
    const firstSession = mockAnswerProps.get('42')?.readSession;
    expect(firstSession).toBeDefined();
    expect(mockAnswerProps.get('11')?.readSession).toBe(firstSession);
    firstSession?.recorded.add('question:7');

    await selectPage(1);
    expect(mockAnswerProps.get('11')?.readSession).toBe(firstSession);
    expect(
      mockAnswerProps.get('11')?.readSession?.recorded.has('question:7'),
    ).toBe(true);

    mockSessionVersion = 2;
    await page.rerender(React.createElement(AnswerDetailScreen));
    const nextSession = mockAnswerProps.get('42')?.readSession;
    expect(nextSession).not.toBe(firstSession);
    expect(nextSession?.recorded.size).toBe(0);
    expect(mockAnswerProps.get('11')?.readSession).toBe(nextSession);
  });

  it('passes metadata-only list endorsements to their matching pages across reordering and account sessions', async () => {
    const firstEndorsements = [
      { elements: [{ type: 'TEXT', content: '合成入口回答标签' }] },
    ];
    const nextEndorsements = [
      { elements: [{ type: 'TEXT', content: '合成相邻回答标签' }] },
    ];
    const entries = [
      { id: '42', endorsements: firstEndorsements },
      { id: '11', endorsements: nextEndorsements },
      { id: '99' },
    ];
    mockPages = [{ data: entries }];
    const host = await render(React.createElement(AnswerDetailScreen));

    expect(mockAnswerProps.get('42')?.endorsementSource).toEqual({
      answerId: '42',
      sessionVersion: 1,
      endorsements: firstEndorsements,
    });
    expect(mockAnswerProps.get('11')?.endorsementSource).toEqual({
      answerId: '11',
      sessionVersion: 1,
      endorsements: nextEndorsements,
    });
    expect(mockAnswerProps.get('99')?.endorsementSource).toBeUndefined();

    mockPages = [{ data: [entries[1], entries[0], entries[2]] }];
    await host.rerender(React.createElement(AnswerDetailScreen));

    expect(mockAnswerProps.get('42')?.endorsementSource?.endorsements).toEqual(
      firstEndorsements,
    );
    expect(mockAnswerProps.get('11')?.endorsementSource?.endorsements).toEqual(
      nextEndorsements,
    );

    mockSessionVersion = 2;
    mockPages = undefined;
    await host.rerender(React.createElement(AnswerDetailScreen));
    expect(mockAnswerProps.get('42')?.endorsementSource).toBeUndefined();

    const newSessionEndorsements = [
      { elements: [{ type: 'TEXT', content: '合成新账号标签' }] },
    ];
    mockPages = [
      { data: [{ id: '42', endorsements: newSessionEndorsements }] },
    ];
    await host.rerender(React.createElement(AnswerDetailScreen));
    expect(mockAnswerProps.get('42')?.endorsementSource).toEqual({
      answerId: '42',
      sessionVersion: 2,
      endorsements: newSessionEndorsements,
    });
  });

  it('prepares neighbors within two pages and moves that window with the selected answer', async () => {
    setList(['11', '42', '99', '100', '101', '102']);
    await render(React.createElement(AnswerDetailScreen));
    expect(
      [...mockAnswerProps.values()]
        .filter((answer) => answer.isPreloading)
        .map((answer) => answer.id),
    ).toEqual(['11', '99', '100']);
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    expect(mockAnswerProps.get('42')?.isPreloading).toBe(false);

    await selectPage(3);
    expect(
      [...mockAnswerProps.values()]
        .filter((answer) => answer.isPreloading)
        .map((answer) => answer.id),
    ).toEqual(['42', '99', '101', '102']);
    expect(mockAnswerProps.get('100')?.isFocused).toBe(true);
    expect(mockAnswerProps.get('11')?.isPreloading).toBe(false);
  });

  it.each(['recommend', 'unknown', undefined])(
    'keeps the selected answer mounted and allows swiping when the question list arrives for %s origin',
    async (answerScene) => {
      mockParams = { ...mockParams, answerScene };
      const page = await render(React.createElement(AnswerDetailScreen));
      const initialPager = mockPagerProps;
      expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
      expect(mockPagerMounts).toBe(1);
      expect(mockPagerSource).toHaveBeenLastCalledWith(
        expect.objectContaining({
          questionId: '7',
          sortBy: 'default',
          context: { scene: answerScene ?? 'unknown' },
        }),
      );

      setList(['11', '42', '99']);
      await page.rerender(React.createElement(AnswerDetailScreen));
      expect(mockPagerMounts).toBe(1);
      expect(mockAnswerMounts.get('42')).toBe(1);
      expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
      expect(mockAnswerProps.get('11')?.isFocused).toBe(false);
      expect(renderedAnswerIds()).toEqual(['11', '42', '99']);
      expect(mockSetPage).toHaveBeenLastCalledWith(1);

      await selectPage(0, initialPager);
      await selectPage(0);
      expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
      expect(mockSetParams).not.toHaveBeenCalled();
      await selectPage(1);
      await startDrag();
      await selectPage(2);
      expect(mockAnswerProps.get('99')?.isFocused).toBe(true);
      expect(mockSetParams).toHaveBeenLastCalledWith({
        id: '99',
        pagedId: '99',
      });
    },
  );

  it('retains the selected answer identity when a refreshed list reorders its indexes', async () => {
    setList(['42', '11', '99']);
    const page = await render(React.createElement(AnswerDetailScreen));
    await selectPage(2);
    mockSetParams.mockClear();
    setList(['99', '42', '11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(mockSetPage).toHaveBeenLastCalledWith(0);
    expect(mockAnswerProps.get('99')?.isFocused).toBe(true);
    expect(mockAnswerMounts.get('99')).toBe(1);
    expect(mockPagerMounts).toBe(1);
    await selectPage(2);
    expect(mockAnswerProps.get('99')?.isFocused).toBe(true);
    await selectPage(0);
    expect(mockSetParams).not.toHaveBeenCalled();
    await startDrag();
    await selectPage(1);
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    expect(mockSetParams).toHaveBeenLastCalledWith({ id: '42', pagedId: '42' });
  });

  it('recovers when the first answer moves beyond the natively mounted pages', async () => {
    let nativeCount = 1;
    let nativeIndex = 0;
    mockSetPage.mockImplementation((index: number) => {
      // Pager 9 drops commands for children that Fabric has not inserted yet.
      if (index < nativeCount) nativeIndex = index;
    });
    const page = await render(React.createElement(AnswerDetailScreen));
    const previousLayout = mockPagerProps.onLayout;
    setList(['11', '99', '101', '42']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(mockSetPage).toHaveBeenCalledWith(3);
    expect(nativeIndex).toBe(0);
    // 隔了三篇，不挂内容，自然也不会被当成正在看的回答。
    expect(mockAnswerProps.has('11')).toBe(false);
    await act(() =>
      previousLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } },
      } as LayoutChangeEvent),
    );
    expect(mockSetPage).toHaveBeenCalledTimes(1);

    nativeCount = 4;
    const firstPage = React.Children.toArray(
      mockPagerProps.children,
    )[0] as React.ReactElement<{
      onLayout: (event: LayoutChangeEvent) => void;
    }>;
    await act(() =>
      firstPage.props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } },
      } as LayoutChangeEvent),
    );
    expect(nativeIndex).toBe(3);
    const visibleId = renderedAnswerIds()[nativeIndex];
    expect(visibleId).toBe('42');
    expect(mockAnswerProps.get(visibleId)?.isFocused).toBe(true);
    expect(mockAnswerMounts.get('42')).toBe(1);
    await act(() =>
      firstPage.props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } },
      } as LayoutChangeEvent),
    );
    expect(mockSetPage).toHaveBeenCalledTimes(2);

    await selectPage(nativeIndex);
    await act(() =>
      mockPagerProps.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } },
      } as LayoutChangeEvent),
    );
    expect(mockSetPage).toHaveBeenCalledTimes(2);
    expect(mockSetParams).not.toHaveBeenCalled();
  });

  it('retries a rejected native position once and still waits for layout confirmation', async () => {
    const page = await render(React.createElement(AnswerDetailScreen));
    setList(['11', '99', '101', '42']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    mockSetPage.mockClear();

    await selectPage(0);
    await selectPage(0);
    await scrollPage(0, 0);
    expect(mockSetPage).toHaveBeenCalledTimes(1);
    expect(mockSetPage).toHaveBeenLastCalledWith(3);
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    expect(mockSetParams).not.toHaveBeenCalled();

    await act(() =>
      mockPagerProps.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 0 } },
      } as LayoutChangeEvent),
    );
    expect(mockSetPage).toHaveBeenCalledTimes(1);
    await act(() =>
      mockPagerProps.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } },
      } as LayoutChangeEvent),
    );
    expect(mockSetPage).toHaveBeenCalledTimes(2);
    await selectPage(3);
    await startDrag();
    await selectPage(2);
    expect(mockAnswerProps.get('101')?.isFocused).toBe(true);
  });

  it('does not restore an obsolete page after a new native swipe starts', async () => {
    const page = await render(React.createElement(AnswerDetailScreen));
    setList(['11', '42', '99']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    mockSetPage.mockClear();
    await startDrag();
    await act(() =>
      mockPagerProps.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } },
      } as LayoutChangeEvent),
    );
    expect(mockSetPage).not.toHaveBeenCalled();
    await selectPage(2);
    expect(mockAnswerProps.get('99')?.isFocused).toBe(true);
  });

  it('keeps a selected answer omitted from a list refresh until the reader leaves it', async () => {
    setList(['42', '11', '99']);
    const page = await render(React.createElement(AnswerDetailScreen));
    await selectPage(2);
    setList(['42', '11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(mockAnswerProps.get('99')?.isFocused).toBe(true);
    expect(mockAnswerMounts.get('99')).toBe(1);
    expect(mockPagerMounts).toBe(1);
    // Keeping the omitted answer makes the rendered page order unchanged.
    expect(mockSetPage).not.toHaveBeenCalled();
    await startDrag();
    await selectPage(1);
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
    expect(mockSetParams).toHaveBeenLastCalledWith({ id: '11', pagedId: '11' });
  });

  it('skips filtered answers but keeps the opened one in place', async () => {
    setList(['11', '42', '99', '12']);
    mockFilteredIds = new Set(['42', '99']);
    const page = await render(React.createElement(AnswerDetailScreen));
    expect(renderedAnswerIds()).toEqual(['11', '42', '12']);
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    // The answer being read stays even when the rules change to match it.
    await selectPage(2);
    mockFilteredIds = new Set(['99', '12']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(renderedAnswerIds()).toEqual(['11', '42', '12']);
    expect(mockAnswerProps.get('12')?.isFocused).toBe(true);
  });

  it('loads on when a page is filtered away, and stops after a few', async () => {
    mockHasNextPage = true;
    setList(['42', '11']);
    const page = await render(React.createElement(AnswerDetailScreen));
    // Without filtering, only a swipe asks for more.
    expect(mockFetchNextPage).not.toHaveBeenCalled();
    const ids = ['42', '11'];
    mockFilteredIds = new Set(['11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(mockFetchNextPage).toHaveBeenCalledTimes(1);
    for (let load = 0; load < 8; load++) {
      mockFetchingNextPage = true;
      await page.rerender(React.createElement(AnswerDetailScreen));
      mockFetchingNextPage = false;
      ids.push(`filtered-${load}`);
      setList(ids);
      mockFilteredIds = new Set(ids.slice(1));
      await page.rerender(React.createElement(AnswerDetailScreen));
    }
    expect(renderedAnswerIds()).toEqual(['42']);
    expect(mockFetchNextPage).toHaveBeenCalledTimes(5);
  });

  it('retries a failed load when the reader swipes at the end', async () => {
    mockHasNextPage = true;
    mockFetchFailed = true;
    setList(['42', '11']);
    mockFilteredIds = new Set(['11']);
    await render(React.createElement(AnswerDetailScreen));
    // The failure itself must not start a request loop.
    expect(mockFetchNextPage).not.toHaveBeenCalled();
    await startDrag();
    expect(mockFetchNextPage).toHaveBeenCalledTimes(1);
  });

  it('retries the first page by swiping when nothing could be loaded', async () => {
    mockFetchFailed = true;
    mockPages = undefined;
    await render(React.createElement(AnswerDetailScreen));
    expect(mockRefetchList).not.toHaveBeenCalled();
    await startDrag();
    expect(mockRefetchList).toHaveBeenCalledTimes(1);
    expect(mockFetchNextPage).not.toHaveBeenCalled();
  });

  it('allows a new selection without dragging after an append that produces no same-position callback', async () => {
    const page = await render(React.createElement(AnswerDetailScreen));
    setList(['42', '11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(mockSetPage).toHaveBeenLastCalledWith(0);
    await selectPage(1);
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
  });

  it('freezes the rendered list when new API data arrives after a drag has started', async () => {
    setList(['42', '11', '99']);
    const page = await render(React.createElement(AnswerDetailScreen));
    await startDrag();
    setList(['99', '42', '11', '100']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(renderedAnswerIds()).toEqual(['42', '11', '99']);
    expect(mockSetPage).not.toHaveBeenCalled();

    await selectPage(1);
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
    await scrollState('settling');
    const gesturePager = mockPagerProps;
    await scrollPage(1, 0);
    await scrollState('idle');
    expect(renderedAnswerIds()).toEqual(['99', '42', '11', '100']);
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
    expect(mockAnswerMounts.get('11')).toBe(1);
    expect(mockPagerMounts).toBe(1);
    expect(mockSetPage).toHaveBeenLastCalledWith(2);
    await selectPage(1, gesturePager);
    await selectPage(1);
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
    await selectPage(2);
    expect(mockSetParams).toHaveBeenLastCalledWith({ id: '11', pagedId: '11' });
  });

  it('uses the settled native position before applying a list when idle precedes the selected callback', async () => {
    setList(['42', '11', '99']);
    const page = await render(React.createElement(AnswerDetailScreen));
    await startDrag();
    setList(['99', '42', '11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    const gesturePager = mockPagerProps;
    await scrollPage(1, 0);
    await scrollState('idle');
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
    expect(mockSetPage).toHaveBeenLastCalledWith(2);
    expect(mockSetParams).toHaveBeenLastCalledWith({ id: '11', pagedId: '11' });
    await selectPage(1, gesturePager);
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
  });

  it('applies only the latest list after multiple updates during a gesture', async () => {
    setList(['42', '11']);
    const page = await render(React.createElement(AnswerDetailScreen));
    await startDrag();
    setList(['99', '42', '11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    setList(['100', '11', '42']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(renderedAnswerIds()).toEqual(['42', '11']);
    await selectPage(1);
    await scrollState('idle');
    expect(renderedAnswerIds()).toEqual(['100', '11', '42']);
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
    // The selected answer stayed at the same index, so no ack gate is needed.
    await selectPage(2);
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
  });

  it('accepts native position verification when a moved-page command emits no selected ack', async () => {
    setList(['42', '11', '99']);
    const page = await render(React.createElement(AnswerDetailScreen));
    await selectPage(2);
    setList(['99', '42', '11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(mockSetPage).toHaveBeenLastCalledWith(0);
    await scrollPage(2, 0);
    await selectPage(2);
    expect(mockAnswerProps.get('99')?.isFocused).toBe(true);
    // Native was already at the desired position and never sent an ack.
    await scrollPage(0, 0);
    await selectPage(1);
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
  });

  it('accepts accessibility navigation through settling without a prior drag or command ack', async () => {
    setList(['42', '11', '99']);
    const page = await render(React.createElement(AnswerDetailScreen));
    await selectPage(2);
    setList(['99', '42', '11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    await scrollState('settling');
    await selectPage(1);
    await scrollPage(1, 0);
    await scrollState('idle');
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    expect(mockSetParams).toHaveBeenLastCalledWith({ id: '42', pagedId: '42' });
  });

  it('accepts real animated scroll movement without dragging or a selected callback', async () => {
    setList(['42', '11', '99']);
    const page = await render(React.createElement(AnswerDetailScreen));
    await selectPage(2);
    setList(['99', '42', '11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    await scrollPage(0, 0.5);
    setList(['11', '99', '42', '100']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(renderedAnswerIds()).toEqual(['99', '42', '11']);
    await scrollPage(1, 0);
    await scrollState('idle');
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    expect(renderedAnswerIds()).toEqual(['11', '99', '42', '100']);
    expect(mockSetPage).toHaveBeenLastCalledWith(2);
  });

  it.each(['questionId', 'sortBy'] as const)(
    'remounts for a real %s change and resets selection to the route entry answer',
    async (field) => {
      setList(['42', '11']);
      const page = await render(React.createElement(AnswerDetailScreen));
      await selectPage(1);
      const oldPager = mockPagerProps;
      mockSetParams.mockClear();
      mockParams = {
        ...mockParams,
        [field]: field === 'questionId' ? '8' : 'updated',
      };
      await page.rerender(React.createElement(AnswerDetailScreen));
      expect(mockPagerMounts).toBe(2);
      expect(mockAnswerMounts.get('42')).toBe(2);
      expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
      expect(mockPagerProps.initialPage).toBe(0);
      await selectPage(1, oldPager);
      expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
      expect(mockSetParams).not.toHaveBeenCalled();

      // Returning before native emits a selection for the new identity must
      // not revive the prior question/sort's selected answer.
      mockParams = {
        id: '42',
        questionId: '7',
        sortBy: 'default',
        answerScene: 'question_feed',
      };
      await page.rerender(React.createElement(AnswerDetailScreen));
      expect(mockPagerMounts).toBe(3);
      expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    },
  );

  it('ignores invalid native indexes without changing the focused answer', async () => {
    await render(React.createElement(AnswerDetailScreen));
    for (const index of [-1, 1, 0.5, Number.NaN]) await selectPage(index);
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    expect(mockSetParams).not.toHaveBeenCalled();
  });
});

describe('answer header question menu', () => {
  it('opens a question menu without answer author or collection data and closes it independently', async () => {
    setList(['42', '11', '99']);
    await render(React.createElement(AnswerDetailScreen));
    expect(mockHeaderProps.floatingActions).toBe(true);
    await scrollAnswer('42', 300);
    expect(mockHeaderProps.collapsed).toBe(false);
    await openHeaderMenu();
    expect(mockHeaderMenuProps.visible).toBe(true);
    expect(mockHeaderMenuProps.type).toBe('question');
    expect(mockHeaderMenuProps.data).toEqual({ id: '7', title: '问题' });
    expect(mockAnswerProps.get('42')).not.toHaveProperty('menuRequested');
    expect(mockAnswerProps.get('42')).not.toHaveProperty('onMenuClose');
    await act(() => mockHeaderMenuProps.onClose());
    expect(mockHeaderMenuProps.visible).toBe(false);
    await openHeaderMenu();
    expect(mockHeaderMenuProps.visible).toBe(true);
  });

  it('keeps the floating menu present and enables it when a cold answer resolves its question', async () => {
    mockParams = { ...mockParams, questionId: undefined };
    mockUnavailableAnswers.add('42');
    const page = await render(React.createElement(AnswerDetailScreen));
    expect(mockHeaderProps.floatingActions).toBe(true);
    expect(mockHeaderProps.onMore).toBeUndefined();

    mockUnavailableAnswers.delete('42');
    mockAnswerQuestions.set('42', { id: '77', title: '已加载的问题' });
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(mockHeaderProps.floatingActions).toBe(true);
    await openHeaderMenu();
    expect(mockHeaderMenuProps.data).toEqual({
      id: '77',
      title: '已加载的问题',
    });
  });

  it('keeps sharing the same question after paging and does not reopen its menu automatically', async () => {
    setList(['42', '11']);
    await render(React.createElement(AnswerDetailScreen));
    await openHeaderMenu();
    expect(mockHeaderMenuProps.visible).toBe(true);
    await selectPage(1);
    expect(mockHeaderMenuProps.visible).toBe(false);
    await selectPage(0);
    expect(mockHeaderMenuProps.visible).toBe(false);
    await selectPage(1);
    await openHeaderMenu();
    expect(mockHeaderMenuProps.visible).toBe(true);
    expect(mockHeaderMenuProps.type).toBe('question');
    expect(mockHeaderMenuProps.data).toEqual({ id: '7', title: '问题' });
    expect(mockHeaderProps.author?.name).toBe('作者 11');
    await act(() => mockHeaderMenuProps.onClose());
    expect(mockHeaderMenuProps.visible).toBe(false);
  });

  it('rejects an outgoing header open or menu close without disturbing the current question menu', async () => {
    setList(['42', '11']);
    await render(React.createElement(AnswerDetailScreen));
    const outgoingMore = mockHeaderProps.onMore;
    const outgoingClose = mockHeaderMenuProps.onClose;
    await selectPage(1);
    await act(() => outgoingMore?.());
    expect(mockHeaderMenuProps.visible).toBe(false);

    await openHeaderMenu();
    expect(mockHeaderMenuProps.visible).toBe(true);
    await act(() => outgoingMore?.());
    expect(mockHeaderMenuProps.visible).toBe(true);
    await act(() => outgoingClose?.());
    expect(mockHeaderMenuProps.visible).toBe(true);
    await act(() => mockHeaderMenuProps.onClose());
    expect(mockHeaderMenuProps.visible).toBe(false);
  });

  it('rejects old scope menu callbacks for the same answer ID after a scope round trip', async () => {
    setList(['42', '11']);
    const page = await render(React.createElement(AnswerDetailScreen));
    const originalMore = mockHeaderProps.onMore;
    const originalClose = mockHeaderMenuProps.onClose;
    const originalParams = mockParams;
    mockParams = { ...mockParams, sortBy: 'updated' };
    await page.rerender(React.createElement(AnswerDetailScreen));
    const middleMore = mockHeaderProps.onMore;
    const middleClose = mockHeaderMenuProps.onClose;
    await openHeaderMenu();
    expect(mockHeaderMenuProps.visible).toBe(true);
    await act(() => originalMore?.());
    await act(() => originalClose?.());
    expect(mockHeaderMenuProps.visible).toBe(true);

    mockParams = originalParams;
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(mockHeaderMenuProps.visible).toBe(false);
    await act(() => originalMore?.());
    await act(() => middleMore?.());
    expect(mockHeaderMenuProps.visible).toBe(false);
    await openHeaderMenu();
    await act(() => originalClose?.());
    await act(() => middleClose?.());
    expect(mockHeaderMenuProps.visible).toBe(true);
    await act(() => mockHeaderMenuProps.onClose());
    expect(mockHeaderMenuProps.visible).toBe(false);
  });

  it.each(['questionId', 'sortBy'] as const)(
    'clears the question menu after a %s change without reviving it in the original scope',
    async (field) => {
      setList(['42', '11']);
      const page = await render(React.createElement(AnswerDetailScreen));
      await openHeaderMenu();
      const originalParams = mockParams;
      mockParams = {
        ...mockParams,
        [field]: field === 'questionId' ? '8' : 'updated',
      };
      await page.rerender(React.createElement(AnswerDetailScreen));
      expect(mockHeaderMenuProps.visible).toBe(false);
      expect(mockHeaderMenuProps.data?.id).toBe(
        field === 'questionId' ? '8' : '7',
      );
      mockParams = originalParams;
      await page.rerender(React.createElement(AnswerDetailScreen));
      expect(mockHeaderMenuProps.visible).toBe(false);
      await openHeaderMenu();
      expect(mockHeaderMenuProps.visible).toBe(true);
      expect(mockHeaderMenuProps.data).toEqual({ id: '7', title: '问题' });
    },
  );
});

describe('answer header state across pager navigation', () => {
  it('reveals the compact header on a reverse scroll deep in the answer and hides it when reading resumes', async () => {
    await render(React.createElement(AnswerDetailScreen));
    await scrollAnswer('42', 60);
    await scrollAnswer('42', 30);
    expect(mockHeaderProps.progress.value).toBe(0);
    await scrollAnswer('42', 400);
    expect(mockHeaderProps.progress.value).toBe(0);
    expect(mockHeaderProps.collapsed).toBe(false);

    await scrollAnswer('42', 392);
    const partial = mockHeaderProps.progress.value;
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(1);
    await scrollAnswer('42', 384);
    expect(mockHeaderProps.progress.value).toBeGreaterThan(partial);
    await scrollAnswer('42', 320);
    expect(mockHeaderProps.progress.value).toBe(1);
    expect(mockHeaderProps.collapsed).toBe(true);
    expect(mockHeaderProps.author?.name).toBe('作者 42');

    await scrollAnswer('42', 400);
    expect(mockHeaderProps.progress.value).toBe(0);
    expect(mockHeaderProps.collapsed).toBe(false);
    expect(mockHeaderProps.onMore).toBeDefined();
  });

  it('fully reveals the compact header between sampled offsets on a short answer', async () => {
    await render(React.createElement(AnswerDetailScreen));
    const layout = { collapseOffset: 80, maxScroll: 110 };
    await scrollAnswer('42', 110, layout);
    expect(mockHeaderProps.collapsed).toBe(false);
    // Reverse samples straddle the midpoint without ever landing exactly on it.
    await scrollAnswer('42', 98, layout);
    await scrollAnswer('42', 92, layout);
    expect(mockHeaderProps.progress.value).toBe(1);
    expect(mockHeaderProps.collapsed).toBe(true);
    await scrollAnswer('42', 84, layout);
    expect(mockHeaderProps.progress.value).toBeGreaterThan(0);
    expect(mockHeaderProps.progress.value).toBeLessThan(1);
    await scrollAnswer('42', 80, layout);
    expect(mockHeaderProps.progress.value).toBe(0);
    expect(mockHeaderProps.collapsed).toBe(false);
  });

  it('keeps queued visibility reports for the committed pager during a suspended switch', async () => {
    let changePager!: (key: string) => void;
    let committed!: ReturnType<typeof useAnswerHeaderState>;
    const suspended = jest.fn();
    const never = new Promise<void>(() => {});
    function Pager({ pagerKey }: { pagerKey: string }) {
      const header = useAnswerHeaderState(pagerKey, '42');
      React.useLayoutEffect(() => {
        committed = header;
      }, [header]);
      if (pagerKey === 'pending') {
        suspended();
        throw never;
      }
      return null;
    }
    function App() {
      const [pagerKey, setPagerKey] = React.useState('current');
      changePager = setPagerKey;
      return React.createElement(
        React.Suspense,
        { fallback: null },
        React.createElement(Pager, { pagerKey }),
      );
    }
    const host = await render(React.createElement(App));
    const original = committed;
    mockDeferHeaderReports = true;
    await act(() => {
      original.onHeaderScroll('42', 400, 80, 1000, true);
      original.onHeaderScroll('42', 320, 80, 1000, true);
    });
    const reports = mockHeaderReports.splice(0);
    expect(reports).toHaveLength(1);
    await act(() => {
      React.startTransition(() => changePager('pending'));
    });
    expect(suspended).toHaveBeenCalled();
    expect(committed).toBe(original);
    await act(() => {
      for (const report of reports) report();
    });
    expect(committed.collapsed).toBe(true);
    await host.unmount();
  });

  it('fades out as the original question title comes back into view', async () => {
    await render(React.createElement(AnswerDetailScreen));
    const layout = { collapseOffset: 140 };
    await scrollAnswer('42', 400, layout);
    await scrollAnswer('42', 300, layout);
    expect(mockHeaderProps.progress.value).toBe(1);
    await scrollAnswer('42', 164, layout);
    expect(mockHeaderProps.progress.value).toBeGreaterThan(0);
    expect(mockHeaderProps.progress.value).toBeLessThan(1);
    await scrollAnswer('42', 140, layout);
    expect(mockHeaderProps.progress.value).toBe(0);
    expect(mockHeaderProps.collapsed).toBe(false);
  });

  it('ignores direction changes from a content resize or an edge rebound', async () => {
    await render(React.createElement(AnswerDetailScreen));
    await scrollAnswer('42', 400);
    await scrollAnswer('42', 300, { scrolling: false });
    expect(mockHeaderProps.progress.value).toBe(0);
    const layout = { maxScroll: 500 };
    await scrollAnswer('42', 600, layout);
    await scrollAnswer('42', 500, layout);
    expect(mockHeaderProps.progress.value).toBe(0);
    await scrollAnswer('42', 480, layout);
    expect(mockHeaderProps.progress.value).toBeGreaterThan(0);
  });

  it('restores each answer’s intermediate progress, offset and author and ignores offscreen changes', async () => {
    setList(['42', '11']);
    await render(React.createElement(AnswerDetailScreen));
    await scrollAnswer('42', 400);
    await scrollAnswer('42', 380);
    const firstProgress = mockHeaderProps.progress.value;
    expect(firstProgress).toBeGreaterThan(0);
    expect(firstProgress).toBeLessThan(1);
    const outgoingAnswer = mockAnswerProps.get('42');
    await revealHeader('11');
    expect(mockHeaderProps.progress.value).toBe(firstProgress);
    await selectPage(1);
    expect(mockHeaderProps.progress.value).toBe(0);
    expect(mockHeaderProps.author?.name).toBe('作者 11');
    await scrollAnswer('11', 350);
    await scrollAnswer('11', 340);
    const nextProgress = mockHeaderProps.progress.value;
    expect(nextProgress).toBeGreaterThan(0);
    expect(nextProgress).toBeLessThan(firstProgress);
    await scrollAnswer('42', 0, { props: outgoingAnswer });
    expect(mockHeaderProps.progress.value).toBe(nextProgress);

    await selectPage(0);
    expect(mockHeaderProps.progress.value).toBe(firstProgress);
    expect(mockHeaderProps.author?.name).toBe('作者 42');
    await scrollAnswer('42', 380);
    expect(mockHeaderProps.progress.value).toBe(firstProgress);
    await scrollAnswer('42', 375);
    expect(mockHeaderProps.progress.value).toBeGreaterThan(firstProgress);
    await selectPage(1);
    expect(mockHeaderProps.progress.value).toBe(nextProgress);
  });

  it('restores the current UI state after a round trip despite a delayed JS visibility report', async () => {
    setList(['42', '11']);
    await render(React.createElement(AnswerDetailScreen));
    mockDeferHeaderReports = true;
    await revealHeader('42');
    expect(mockHeaderProps.progress.value).toBe(1);
    expect(mockHeaderReports.length).toBeGreaterThan(0);
    const staleReports = mockHeaderReports.splice(0);
    mockDeferHeaderReports = false;
    await selectPage(1);
    await act(() => {
      for (const report of staleReports) report();
    });
    expect(mockHeaderProps.collapsed).toBe(false);
    expect(mockHeaderProps.progress.value).toBe(0);
    await selectPage(0);
    expect(mockHeaderProps.collapsed).toBe(true);
    expect(mockHeaderProps.progress.value).toBe(1);
    await scrollAnswer('42', 400);
    await act(() => {
      for (const report of staleReports) report();
    });
    expect(mockHeaderProps.collapsed).toBe(false);
    expect(mockHeaderProps.progress.value).toBe(0);
  });

  it('keeps intermediate appearance during a horizontal drag and a canceled swipe', async () => {
    setList(['42', '11']);
    await render(React.createElement(AnswerDetailScreen));
    await scrollAnswer('42', 400);
    await scrollAnswer('42', 380);
    const partial = mockHeaderProps.progress.value;
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(1);
    await startDrag();
    await scrollPage(0, 0.65);
    await revealHeader('11');
    expect(mockHeaderProps.progress.value).toBe(partial);
    expect(mockHeaderProps.author?.name).toBe('作者 42');
    await scrollState('settling');
    await scrollPage(0, 0);
    await scrollState('idle');
    expect(mockHeaderProps.progress.value).toBe(partial);
    await startDrag();
    await scrollPage(0, 0.5);
    await selectPage(1);
    expect(mockHeaderProps.progress.value).toBe(0);
    expect(mockHeaderProps.author?.name).toBe('作者 11');
  });

  it('preserves collapse state by answer identity when a list refresh changes indexes', async () => {
    setList(['42', '11', '99']);
    const page = await render(React.createElement(AnswerDetailScreen));
    await selectPage(2);
    await revealHeader('99');
    const oldPager = mockPagerProps;
    setList(['99', '42', '11']);
    await page.rerender(React.createElement(AnswerDetailScreen));
    expect(mockHeaderProps.collapsed).toBe(true);
    expect(mockHeaderProps.author?.name).toBe('作者 99');

    await selectPage(2, oldPager);
    expect(mockHeaderProps.collapsed).toBe(true);
    expect(mockHeaderProps.author?.name).toBe('作者 99');
    await selectPage(0);
    await startDrag();
    await selectPage(1);
    expect(mockHeaderProps.collapsed).toBe(false);
    expect(mockHeaderProps.author?.name).toBe('作者 42');
    await selectPage(0);
    expect(mockHeaderProps.collapsed).toBe(true);
    expect(mockHeaderProps.author?.name).toBe('作者 99');
  });

  it.each(['questionId', 'sortBy'] as const)(
    'clears snapshots and rejects stale callbacks across a %s scope round trip',
    async (field) => {
      setList(['42', '11']);
      const page = await render(React.createElement(AnswerDetailScreen));
      await revealHeader('42');
      expect(mockHeaderProps.collapsed).toBe(true);
      const first = mockAnswerProps.get('42');
      await selectPage(1);
      await revealHeader('11');
      const originalParams = mockParams;
      mockParams = {
        ...mockParams,
        [field]: field === 'questionId' ? '8' : 'updated',
      };
      await page.rerender(React.createElement(AnswerDetailScreen));
      const second = mockAnswerProps.get('42');
      expect(second?.scopeVersion).not.toBe(first?.scopeVersion);
      await revealHeader('42', first);
      expect(mockHeaderProps.progress.value).toBe(0);
      expect(mockHeaderProps.collapsed).toBe(false);
      expect(mockHeaderProps.author?.name).toBe('作者 42');
      await revealHeader('42');
      expect(mockHeaderProps.collapsed).toBe(true);

      mockParams = originalParams;
      await page.rerender(React.createElement(AnswerDetailScreen));
      await revealHeader('42', first);
      await revealHeader('42', second);
      expect(mockHeaderProps.progress.value).toBe(0);
      expect(mockHeaderProps.collapsed).toBe(false);
      await selectPage(1);
      expect(mockHeaderProps.progress.value).toBe(0);
      await selectPage(0);
      await revealHeader('42');
      expect(mockHeaderProps.collapsed).toBe(true);
    },
  );
});

test('routes preview mode to the list and honors its explicit detail escape', async () => {
  mockReadingMode = 'preview-list';
  mockParams = { ...mockParams, sortBy: 'created' };
  const host = await render(React.createElement(AnswerDetailScreen));
  expect(host.getByTestId('answer-preview-list')).toHaveTextContent(
    mockParams.id,
  );
  expect(mockPreviewProps).toHaveBeenLastCalledWith(
    expect.objectContaining({
      answerId: mockParams.id,
      questionId: mockParams.questionId,
      sortBy: 'created',
      answerContext: { scene: 'question_feed' },
    }),
  );
  expect(mockPagerMounts).toBe(0);
  mockParams = { ...mockParams, readingMode: 'detail' };
  await host.rerender(React.createElement(AnswerDetailScreen));
  expect(host.queryByTestId('answer-preview-list')).toBeNull();
  expect(mockPagerMounts).toBe(1);
});

function adaptiveAnswerScreen(twoPane: boolean) {
  return React.createElement(
    PaneContext.Provider,
    {
      value: {
        width: twoPane ? 480 : 800,
        height: 800,
        visible: true,
        twoPane,
      },
    },
    React.createElement(AnswerDetailScreen),
  );
}

test('two panes load no extra answers, since they cannot be swiped to', async () => {
  mockHasNextPage = true;
  setList(['42', '11']);
  mockFilteredIds = new Set(['11']);
  const host = await render(adaptiveAnswerScreen(true));
  // The native pager reports its page on mount as well.
  await selectPage(0);
  expect(mockFetchNextPage).not.toHaveBeenCalled();
  await host.rerender(adaptiveAnswerScreen(false));
  expect(mockFetchNextPage).toHaveBeenCalledTimes(1);
});

test('two-pane rotation disables swiping while retaining the current answer, scroll and read session', async () => {
  setList(['42', '11']);
  const host = await render(adaptiveAnswerScreen(false));
  expect(mockPagerProps.scrollEnabled).toBe(true);
  await selectPage(1);
  await scrollAnswer('11', 340);
  await scrollAnswer('11', 320);
  const progress = mockHeaderProps.progress.value;
  expect(progress).toBeGreaterThan(0);
  expect(progress).toBeLessThan(1);
  const session = mockAnswerProps.get('11')?.readSession;
  expect(session).toBeDefined();
  session?.recorded.add('question:7');

  await host.rerender(adaptiveAnswerScreen(true));
  expect(mockPagerProps.scrollEnabled).toBe(false);
  expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
  expect(mockHeaderProps.progress.value).toBe(progress);
  expect(mockAnswerProps.get('11')?.readSession).toBe(session);
  expect(mockPagerMounts).toBe(1);
  expect(mockAnswerMounts.get('11')).toBe(1);

  await host.rerender(adaptiveAnswerScreen(false));
  expect(mockPagerProps.scrollEnabled).toBe(true);
  expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
  expect(mockHeaderProps.progress.value).toBe(progress);
  expect(mockAnswerProps.get('11')?.readSession).toBe(session);
  expect(session?.recorded.has('question:7')).toBe(true);
  await scrollAnswer('11', 315);
  expect(mockHeaderProps.progress.value).toBeGreaterThan(progress);
  expect(mockPagerMounts).toBe(1);
  expect(mockAnswerMounts.get('11')).toBe(1);
});

test('rotation preserves an already open preview reading mode', async () => {
  mockReadingMode = 'preview-list';
  const host = await render(adaptiveAnswerScreen(false));
  expect(host.getByTestId('answer-preview-list')).toHaveTextContent('42');

  await host.rerender(adaptiveAnswerScreen(true));
  expect(host.getByTestId('answer-preview-list')).toHaveTextContent('42');

  await host.rerender(adaptiveAnswerScreen(false));
  expect(host.getByTestId('answer-preview-list')).toHaveTextContent('42');
  expect(mockPagerMounts).toBe(0);
});

test('keeps profile navigation across questions and passes its source to both reading modes', async () => {
  mockParams = {
    id: '42',
    questionId: '7',
    title: '入口问题',
    sortBy: 'default',
    answerScene: 'profile_answer',
    memberId: 'member-a',
    memberSort: 'voteups',
  };
  mockAnswerQuestions.set('42', { id: '7', title: '问题一' });
  mockAnswerQuestions.set('11', { id: '8', title: '问题二' });
  mockPages = [
    {
      data: [
        { id: '42', question: { id: '7' } },
        { id: '11', question: { id: '8' } },
      ],
    },
  ];
  const host = await render(React.createElement(AnswerDetailScreen));
  expect(mockPagerSource).toHaveBeenLastCalledWith(
    expect.objectContaining({
      context: {
        scene: 'profile_answer',
        memberId: 'member-a',
        memberSort: 'voteups',
      },
    }),
  );
  expect(mockAnswerProps.get('11')?.questionId).toBe('8');
  expect(mockAnswerProps.get('11')?.initialTitle).toBeUndefined();
  await selectPage(1);
  expect(mockHeaderProps.title).toBe('问题二');
  await act(() => mockHeaderProps.onTitlePress?.());
  expect(mockRouter.push).toHaveBeenLastCalledWith('/question/8');
  expect(mockSetParams).toHaveBeenLastCalledWith({
    id: '11',
    pagedId: '11',
    questionId: '8',
    title: undefined,
  });
  const mounts = mockPagerMounts;
  mockParams = {
    ...mockParams,
    id: '11',
    pagedId: '11',
    questionId: '8',
    title: undefined,
  };
  await host.rerender(React.createElement(AnswerDetailScreen));
  expect(mockPagerMounts).toBe(mounts);
  expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
  mockUnavailableAnswers.add('11');
  await host.rerender(React.createElement(AnswerDetailScreen));
  expect(mockHeaderProps.title).toBe('加载中...');
  expect(mockHeaderProps.author).toBeUndefined();
  await act(() => mockHeaderProps.onTitlePress?.());
  expect(mockRouter.push).toHaveBeenLastCalledWith('/question/8');
  mockReadingMode = 'preview-list';
  await host.rerender(React.createElement(AnswerDetailScreen));
  expect(mockPreviewProps).toHaveBeenLastCalledWith(
    expect.objectContaining({
      answerId: '11',
      answerContext: {
        scene: 'profile_answer',
        memberId: 'member-a',
        memberSort: 'voteups',
      },
    }),
  );
  await host.unmount();
});

test('a link opened over the page replaces the answer the reader paged to', async () => {
  mockParams = { id: '42', questionId: '7', sortBy: 'default' };
  setList(['42', '11']);
  const page = await render(React.createElement(AnswerDetailScreen));
  await selectPage(1);
  mockParams = { ...mockParams, id: '11', pagedId: '11' };
  await page.rerender(React.createElement(AnswerDetailScreen));
  expect(mockPagerMounts).toBe(1);

  mockParams = { id: '99', sortBy: 'default' };
  setList(['99']);
  await page.rerender(React.createElement(AnswerDetailScreen));
  expect(mockPagerMounts).toBe(2);
  expect(renderedAnswerIds()).toEqual(['99']);
  expect(mockAnswerProps.get('99')?.isFocused).toBe(true);
});

test.each(['unknown', undefined])(
  'uses the question metadata while a swiped answer is loading for %s origin',
  async (answerScene) => {
    mockParams = { id: '42', questionId: '7', sortBy: 'default', answerScene };
    mockAnswerQuestions.set('42', { id: '7', title: '合成问题' });
    mockUnavailableAnswers.add('11');
    setList(['42', '11']);
    await render(React.createElement(AnswerDetailScreen));
    expect(mockAnswerProps.get('11')?.questionId).toBe('7');
    expect(mockPagerSource).toHaveBeenLastCalledWith(
      expect.objectContaining({ context: { scene: 'unknown' } }),
    );

    await selectPage(1);
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
    expect(mockSetParams).toHaveBeenLastCalledWith({ id: '11', pagedId: '11' });
    expect(mockHeaderProps.title).toBe('合成问题');
    await act(() => mockHeaderProps.onTitlePress?.());
    expect(mockRouter.push).toHaveBeenLastCalledWith('/question/7');
    await openHeaderMenu();
    expect(mockHeaderMenuProps.data).toEqual({ id: '7', title: '合成问题' });
  },
);

test.each([false, true])(
  'resolves a missing question from the selected answer before the default pager list arrives (paused=%s)',
  async (paused) => {
    mockParams = { id: '42', sortBy: 'default' };
    mockUnavailableAnswers.add('42');
    if (paused) mockPausedAnswers.add('42');
    const host = await render(React.createElement(AnswerDetailScreen));
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    expect(mockPagerSource).toHaveBeenLastCalledWith(
      expect.objectContaining({
        questionId: undefined,
        initialAnswer: undefined,
        context: { scene: 'unknown' },
      }),
    );
    expect(mockPagerMounts).toBe(1);

    mockUnavailableAnswers.delete('42');
    mockPausedAnswers.delete('42');
    mockAnswerQuestions.set('42', {
      id: 'resolved-question',
      title: '合成问题',
    });
    await host.rerender(React.createElement(AnswerDetailScreen));
    expect(mockPagerSource).toHaveBeenLastCalledWith(
      expect.objectContaining({ questionId: 'resolved-question' }),
    );
    expect(mockPagerMounts).toBe(2);
    expect(renderedAnswerIds()).toEqual(['42']);

    setList(['11', '99']);
    await host.rerender(React.createElement(AnswerDetailScreen));
    expect(renderedAnswerIds()).toEqual(['42', '11', '99']);
    expect(mockAnswerProps.get('42')?.isFocused).toBe(true);
    expect(mockAnswerMounts.get('42')).toBe(2);
    expect(mockPagerMounts).toBe(2);
    expect(mockAnswerProps.get('11')?.questionId).toBe('resolved-question');
    await startDrag();
    await selectPage(1);
    expect(mockAnswerProps.get('11')?.isFocused).toBe(true);
    expect(mockSetParams).toHaveBeenLastCalledWith({ id: '11', pagedId: '11' });
  },
);

test.each(['unknown', undefined])(
  'keeps the original %s origin in preview mode without mounting the pager',
  async (answerScene) => {
    mockReadingMode = 'preview-list';
    mockParams = { ...mockParams, answerScene };
    const host = await render(React.createElement(AnswerDetailScreen));
    expect(host.getByTestId('answer-preview-list')).toHaveTextContent('42');
    expect(mockPreviewProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ answerContext: { scene: 'unknown' } }),
    );
    expect(mockPagerSource).not.toHaveBeenCalled();
    expect(mockPagerMounts).toBe(0);
  },
);
