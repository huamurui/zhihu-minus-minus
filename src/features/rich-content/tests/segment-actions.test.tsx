import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react-native';
import { AxiosHeaders } from 'axios';
import * as Clipboard from 'expo-clipboard';
import type { ComponentProps } from 'react';
import { ScrollView, View } from 'react-native';
import apiClient from '@/api/client';
import {
  createSegmentReaction,
  reactAnswerSegment,
  unreactAnswerSegment,
} from '@/api/zhihu/answer';
import { ScreenOverlayHost } from '@/components/overlays/ScreenOverlay';
import type { ZhihuSegmentInfo } from '@/types/zhihu';
import { showToast } from '@/utils/toast';
import { compileZhihuDocument, mapRichTextSelection } from '../compileRichText';
import type { SelectionCommentSheet } from '../components/SelectionCommentSheet';
import { LinkCard, ZhihuContent } from '../components/ZhihuContent';
import type { ZhihuDOMContentProps } from '../components/ZhihuDOMContent';
import type { ZhihuNativeContent } from '../components/ZhihuNativeContent';
import { walkZhihuDocument } from '../documentTraversal';
import likedFixture from '../fixtures/cases/answer-liked-segment-001.json';
import spanSegmentsFixture from '../fixtures/cases/answer-span-segments-001.json';
import { normalizeZhihuDocument } from '../normalization/normalizeZhihuDocument';
import { segmentCommentCount } from '../segmentHighlight';

let mockNativeProps: ComponentProps<typeof ZhihuNativeContent>;
let mockDomProps: ZhihuDOMContentProps;
let mockSegmentTapEnabled = true;
let mockPaneActive = true;
let mockSettledPaneActive = true;
let mockPaneEntering = false;
let mockCommentSheet: ComponentProps<typeof SelectionCommentSheet>;
let mockActionSheetTitle: string | undefined;
let mockCloseActions: (() => void) | undefined;
const mockPush = jest.fn();

jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('../../../components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: 'ThemedLoadingIndicator',
}));
jest.mock('@shopify/flash-list', () => ({ useFlashListContext: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => null,
}));
jest.mock('@/features/adaptive-layout/PaneContext', () => ({
  useOriginPane: () => null,
  usePaneActive: () => mockPaneActive,
  useSettledPaneActive: () => mockSettledPaneActive,
  usePaneEntering: () => mockPaneEntering,
  usePaneDimensions: () => ({ width: 390, height: 844 }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 12, left: 0, right: 0 }),
}));
jest.mock('@/components/ContentActionBar', () => ({
  CONTENT_ACTION_BAR_HEIGHT: 52,
  getContentActionBarBottom: () => 24,
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('../../../api/zhihu/answer', () => ({
  ...jest.requireActual('../../../api/zhihu/answer'),
  getAnswer: jest.fn(),
  createSegmentReaction: jest.fn(),
  reactAnswerSegment: jest.fn(async () => ({})),
  unreactAnswerSegment: jest.fn(async () => ({})),
}));
jest.mock('../../../api/zhihu/article', () => ({ getArticle: jest.fn() }));
jest.mock('../../../api/zhihu/pin', () => ({ getPin: jest.fn() }));
jest.mock('../../../api/zhihu/question', () => ({ getQuestion: jest.fn() }));
jest.mock('../components/SelectionCommentSheet', () => ({
  SelectionCommentSheet: (
    props: ComponentProps<typeof SelectionCommentSheet>,
  ) => {
    mockCommentSheet = props;
    const { Text } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <Text>正在编辑划线评论</Text>;
  },
}));
jest.mock('../../../utils/toast', () => ({ showToast: jest.fn() }));
jest.mock('../../../components/ImageActionBottomSheet', () => ({
  ImageActionBottomSheet: () => null,
}));
jest.mock('../../../components/ImagePreviewModal', () => ({
  ImagePreviewModal: () => null,
}));
jest.mock('../../../components/BouncyButton', () => ({
  BouncyButton: ({
    children,
    onPress,
    disabled,
    testID,
  }: {
    children?: React.ReactNode;
    onPress?: () => void;
    disabled?: boolean;
    testID?: string;
  }) => {
    const { Pressable } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return (
      <Pressable testID={testID} disabled={disabled} onPress={onPress}>
        {children}
      </Pressable>
    );
  },
}));
jest.mock('expo-glass-effect', () => ({
  GlassContainer: ({ children }: { children?: React.ReactNode }) => children,
}));
jest.mock('../../../components/surfaces/FloatingSurface', () => ({
  FloatingSurface: ({ children }: { children?: React.ReactNode }) => children,
  useIsLiquidGlassActive: () => false,
}));
jest.mock('../../../components/CommentActionSheet', () => ({
  CommentActionSheet: () => null,
}));
jest.mock('../../../components/CommentComposer', () => ({
  CommentComposer: () => {
    const { Text } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <Text testID="segment-sheet-composer">inline-composer</Text>;
  },
}));
jest.mock('../../../components/CommentContent', () => ({
  CommentContent: ({ htmlContent }: { htmlContent: string }) => {
    const { Text } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <Text>{htmlContent}</Text>;
  },
}));
jest.mock('../../../components/CommentIdentityBadges', () => ({
  CommentIdentityBadges: () => null,
}));
jest.mock('../../../components/LikeButton', () => ({
  LikeButton: () => null,
}));
jest.mock('../../../components/QueryErrorView', () => ({
  QueryErrorView: ({ message }: { message: string }) => {
    const { Text } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <Text>{message}</Text>;
  },
}));
jest.mock('../../../components/StableAvatar', () => ({
  StableAvatar: () => null,
}));
jest.mock('../../../components/overlays/SheetScrollView', () => ({
  SheetScrollView: (props: Record<string, unknown>) => {
    const { ScrollView } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <ScrollView {...props} />;
  },
}));
jest.mock('../../../components/overlays/BottomSheet', () => ({
  BottomSheet: ({
    visible,
    title,
    onClose,
    children,
  }: {
    visible: boolean;
    title?: string;
    onClose: () => void;
    children?: React.ReactNode;
  }) => {
    const { Text, View } =
      jest.requireActual<typeof import('react-native')>('react-native');
    if (!visible) return null;
    mockCloseActions = onClose;
    return (
      <View testID="segment-discussion-sheet">
        {title ? <Text testID="segment-sheet-title">{title}</Text> : null}
        {children}
      </View>
    );
  },
}));
jest.mock('../../../components/overlays/ActionSheet', () => ({
  ActionSheet: ({
    visible,
    title,
    onClose,
  }: {
    visible: boolean;
    title?: string;
    onClose: () => void;
  }) => {
    if (visible) {
      mockActionSheetTitle = title;
      mockCloseActions = onClose;
    }
    return null;
  },
}));
jest.mock('../../../components/Themed', () => {
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Text: native.Text,
    View: native.View,
    useRuntimeThemeColors: () => ({ onPrimary: '#fff' }),
    useThemeColor: () => '#222',
  };
});
jest.mock('../../../components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('../../../store/useSettingsStore', () => {
  const settings = () => ({
    richContentRenderer: 'native-v2',
    enableSegmentTap: mockSegmentTapEnabled,
    fontSizeScale: 1,
    lineHeightScale: 1.5,
  });
  return {
    useSettingsStore: Object.assign(settings, { getState: settings }),
  };
});
jest.mock(
  '../components/ZhihuDOMContent',
  () => (props: ZhihuDOMContentProps) => {
    mockDomProps = props;
    return null;
  },
);
jest.mock('../components/ZhihuNativeContent', () => ({
  isRichTextNativeAvailable: () => true,
  ZhihuNativeContent: (props: ComponentProps<typeof ZhihuNativeContent>) => {
    mockNativeProps = props;
    return null;
  },
}));

test('link card descriptions decode numeric entities and separate paragraphs', async () => {
  const client = new QueryClient();
  const host = await render(
    <QueryClientProvider client={client}>
      <LinkCard
        url="https://example.test/story"
        cardInfo={{
          display: { title: '链接', desc: '<p>甲 &#38; 乙</p><p>丙</p>' },
        }}
        onPress={jest.fn()}
        surfaceColor="#fff"
        colorScheme="light"
      />
    </QueryClientProvider>,
  );
  expect(host.getByText('甲 & 乙 丙')).toBeVisible();
  await host.unmount();
  client.clear();
});

const sourceHtml =
  '<p data-pid="p-one">甲<span class="highlight-wrap">乙😀</span>丙</p>';
const segment: ZhihuSegmentInfo = {
  pid: 'p-one',
  text: '甲乙😀丙',
  marks: [
    {
      start_index: 1,
      end_index: 4,
      seg_info: {
        seg_ids: ['200'],
        is_like: false,
        like_count: 8,
        comment_count: 2,
      },
    },
  ],
};
const get = jest.mocked(apiClient.get);

function segmentCommentResponse(data: unknown) {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config: { headers: new AxiosHeaders() },
  };
}

async function renderSegmentActions(commentCount: number) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const segmentInfos = [
    {
      ...segment,
      marks: segment.marks.map((mark) =>
        mark.seg_info
          ? {
              ...mark,
              seg_info: { ...mark.seg_info, comment_count: commentCount },
            }
          : mark,
      ),
    },
  ];
  const host = await render(
    <QueryClientProvider client={client}>
      <ZhihuContent
        content={sourceHtml}
        segmentInfos={segmentInfos}
        objectId="42"
        type="answer"
        renderer="webview"
      />
    </QueryClientProvider>,
  );
  const nodeId = mockDomProps.segmentParagraphs?.get(segment.pid)
    ?.annotations[0].run.id;
  if (!nodeId) throw new Error('Missing test annotation');
  return {
    host,
    client,
    open: () => act(() => mockDomProps.onSegmentPress?.(segment.pid, nodeId)),
    commentLabel: () =>
      host.queryByTestId('segment-sheet-comment-heading')?.props.children,
    async cleanup() {
      await host.unmount();
      client.clear();
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  get.mockReset().mockResolvedValue(segmentCommentResponse({}));
  mockActionSheetTitle = undefined;
  mockCloseActions = undefined;
  mockSegmentTapEnabled = true;
  mockPaneActive = true;
  mockSettledPaneActive = true;
  mockPaneEntering = false;
});

it('holds back the rest of the body while its page is opening, whichever page it is on', async () => {
  const client = new QueryClient();
  const body = (paused?: boolean) => (
    <QueryClientProvider client={client}>
      <ZhihuContent
        content={sourceHtml}
        objectId="42"
        type="answer"
        progressive
        pauseProgressiveTail={paused}
      />
    </QueryClientProvider>
  );
  mockPaneEntering = true;
  const host = await render(body());
  expect(mockNativeProps.pauseProgressiveTail).toBe(true);

  mockPaneEntering = false;
  await host.rerender(body(false));
  expect(mockNativeProps.pauseProgressiveTail).toBe(false);
  await host.rerender(body(true));
  expect(mockNativeProps.pauseProgressiveTail).toBe(true);
  await host.unmount();
  client.clear();
});

it('shows inline comments and API total when segment sheet opens and reuses it on reopen', async () => {
  const { promise, resolve } =
    Promise.withResolvers<ReturnType<typeof segmentCommentResponse>>();
  get.mockReturnValueOnce(promise);
  const { host, open, commentLabel, cleanup } = await renderSegmentActions(0);
  expect(get).not.toHaveBeenCalled();
  await open();
  expect(commentLabel()).toBe('划线评论');
  expect(get).toHaveBeenCalledWith(
    '/comment_v5/answers/42/segment/root_comment?segment_id=200&order_by=score&limit=20&offset=',
  );
  await act(() =>
    resolve(
      segmentCommentResponse({
        counts: { total_counts: 2 },
        paging: { totals: 1, is_end: true },
        data: [
          {
            id: '500',
            content: '很赞同这段话',
            author: { name: '知友甲', id: 'u1', url_token: 'u1' },
            child_comment_count: 0,
            child_comments: [],
          },
        ],
      }),
    ),
  );
  await waitFor(() => expect(commentLabel()).toBe('2 条划线评论'));
  expect(host.getByText('很赞同这段话')).toBeTruthy();
  expect(host.getByText('知友甲')).toBeTruthy();
  await act(() => mockCloseActions?.());
  await open();
  expect(commentLabel()).toBe('2 条划线评论');
  expect(get).toHaveBeenCalledTimes(1);
  await cleanup();
});

it.each([
  [
    'zero total',
    5,
    { counts: { total_counts: 0 }, paging: { totals: 2, is_end: true } },
    '0 条划线评论',
  ],
  [
    'invalid primary total',
    0,
    { counts: { total_counts: -1 }, paging: { totals: 3, is_end: true } },
    '3 条划线评论',
  ],
  [
    'invalid totals',
    0,
    {
      counts: { total_counts: '3' },
      paging: { totals: Number.MAX_SAFE_INTEGER + 1, is_end: true },
    },
    '划线评论',
  ],
] as const)(
  'shows the expected label for %s',
  async (_case, segmentCount, data, label) => {
    get.mockResolvedValueOnce(segmentCommentResponse(data));
    const { client, open, commentLabel, cleanup } =
      await renderSegmentActions(segmentCount);
    await open();
    expect(get).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
      expect(commentLabel()).toBe(label);
    });
    await cleanup();
  },
);

it.each([
  [5, '5 条划线评论'],
  [0, '划线评论'],
] as const)(
  'silently falls back to segment metadata after a request failure (count %i)',
  async (segmentCount, label) => {
    get.mockRejectedValueOnce(new Error('synthetic request failure'));
    const { client, open, commentLabel, cleanup } =
      await renderSegmentActions(segmentCount);
    await open();
    expect(get).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(commentLabel()).toBe(label);
    expect(showToast).not.toHaveBeenCalled();
    await cleanup();
  },
);

it.each(['webview', 'native-v2'] as const)(
  'keeps %s selection actions in the current viewport outside the scrolling body and discards inactive selections',
  async (renderer) => {
    const client = new QueryClient({
      defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
    });
    const html = '<p data-pid="p-one">甲乙😀丙</p>';
    const page = (objectId = '42', selectable = true) => (
      <QueryClientProvider client={client}>
        <View testID="other-pane">
          <ScreenOverlayHost />
        </View>
        <View testID="reading-pane">
          <ScreenOverlayHost>
            <ScrollView testID="scroll-body">
              <ZhihuContent
                content={html}
                objectId={objectId}
                type="answer"
                renderer={renderer}
                selectable={selectable}
                segmentInfos={[segment]}
              />
            </ScrollView>
          </ScreenOverlayHost>
        </View>
      </QueryClientProvider>
    );
    const selection = {
      text: '乙😀',
      startParagraphId: 'p-one',
      endParagraphId: 'p-one',
      startOffset: 1,
      endOffset: 4,
    };
    const select = () => {
      if (renderer === 'webview') {
        const callback = mockDomProps.onTextSelected;
        return () => callback?.(selection);
      }
      const callback = mockNativeProps.onSelectionChange;
      const document = normalizeZhihuDocument(html, {
        documentId: 'answer:42',
      }).document;
      const part = compileZhihuDocument(document, {
        fontSize: 17,
        lineHeight: 25,
      }).parts.find((item) => item.type === 'flow');
      if (part?.type !== 'flow') throw new Error('Missing test flow');
      const { flow } = part;
      return () =>
        callback?.(
          {
            start: 1,
            end: 4,
            flowId: flow.id,
            textVersion: flow.textVersion,
            mapping: mapRichTextSelection(flow, 1, 4),
          },
          flow,
          document,
        );
    };
    const host = await render(page());
    const reading = within(host.getByTestId('reading-pane'));
    const originalSelect = select();
    await act(originalSelect);
    expect(reading.getByText(selection.text)).toBeOnTheScreen();
    expect(
      within(host.getByTestId('scroll-body')).queryByText('赞同'),
    ).toBeNull();
    expect(
      within(host.getByTestId('other-pane')).queryByText('赞同'),
    ).toBeNull();
    await fireEvent.press(reading.getByLabelText('取消选区操作'));
    expect(reading.queryByLabelText('赞同所选文字')).toBeNull();
    expect(createSegmentReaction).not.toHaveBeenCalled();

    await act(originalSelect);
    await fireEvent.press(reading.getByLabelText('评论所选文字'));
    expect(mockCommentSheet).toMatchObject({ answerId: '42', selection });
    expect(reading.getByText('正在编辑划线评论')).toBeOnTheScreen();
    expect(reading.queryByLabelText('赞同所选文字')).toBeNull();
    expect(createSegmentReaction).not.toHaveBeenCalled();
    await act(() => mockCommentSheet.onClose());
    expect(reading.queryByText('正在编辑划线评论')).toBeNull();

    await act(originalSelect);
    await host.rerender(page('42', false));
    expect(
      (renderer === 'webview' ? mockDomProps : mockNativeProps).selectable,
    ).toBe(false);
    await act(originalSelect);
    expect(reading.queryByText(selection.text)).toBeNull();
    await host.rerender(page());
    await act(originalSelect);
    expect(reading.queryByText(selection.text)).toBeNull();

    await act(select());
    const previousAnswer = select();
    await host.rerender(page('43'));
    await act(previousAnswer);
    expect(reading.queryByText(selection.text)).toBeNull();
    await host.rerender(page());
    await act(select());
    const beforeLeaving = select();
    // 正在选字：一盖住就收掉，之后不能又打开。
    const isSelectable = () =>
      (renderer === 'webview' ? mockDomProps : mockNativeProps).selectable;
    mockPaneActive = false;
    await host.rerender(page());
    expect(isSelectable()).toBe(false);
    await act(beforeLeaving);
    expect(reading.queryByText(selection.text)).toBeNull();
    await host.rerender(page());
    expect(isSelectable()).toBe(false);
    mockSettledPaneActive = false;
    await host.rerender(page());
    mockPaneActive = true;
    await host.rerender(page());
    await act(beforeLeaving);
    expect(reading.queryByText(selection.text)).toBeNull();
    mockSettledPaneActive = true;
    await host.rerender(page());
    expect(isSelectable()).toBe(true);
    await act(beforeLeaving);
    expect(reading.queryByText(selection.text)).toBeNull();

    await act(select());
    await fireEvent.press(reading.getByLabelText('赞同所选文字'));
    await waitFor(() => {
      expect(createSegmentReaction).toHaveBeenCalledWith(
        '42',
        selection.text,
        'p-one',
        1,
        'p-one',
        4,
      );
      expect(reading.queryByLabelText('赞同所选文字')).toBeNull();
    });
    await host.unmount();
    client.clear();
  },
);

it('waits for the page switch to finish before switching text selection when nothing is selected', async () => {
  const client = new QueryClient();
  const page = () => (
    <QueryClientProvider client={client}>
      <ZhihuContent
        content="<p>正文</p>"
        objectId="42"
        type="answer"
        renderer="native-v2"
        // 每次都是新数组，组件才会重画并读到新的可见状态。
        segmentInfos={[]}
      />
    </QueryClientProvider>
  );
  const host = await render(page());
  const step = async (active: boolean, settled: boolean) => {
    mockPaneActive = active;
    mockSettledPaneActive = settled;
    await host.rerender(page());
    return mockNativeProps.selectable;
  };
  expect(await step(true, true)).toBe(true);
  expect(await step(false, true)).toBe(true);
  expect(await step(false, false)).toBe(false);
  expect(await step(true, false)).toBe(false);
  expect(await step(true, true)).toBe(true);
  await host.unmount();
  client.clear();
});

it('keeps selection and links when segment highlights are hidden and restores segment actions when shown', async () => {
  const client = new QueryClient();
  const page = (
    renderer: 'native-v2' | 'webview',
    type: 'answer' | 'article' = 'answer',
  ) => (
    <QueryClientProvider client={client}>
      <ZhihuContent
        content={sourceHtml}
        segmentInfos={[segment]}
        objectId="42"
        type={type}
        renderer={renderer}
      />
    </QueryClientProvider>
  );
  const host = await render(page('webview'));
  const nodeId = mockDomProps.segmentParagraphs?.get(segment.pid)
    ?.annotations[0].run.id;
  expect(nodeId).toBeTruthy();
  mockSegmentTapEnabled = false;
  await host.rerender(page('native-v2'));
  expect(mockNativeProps.onSegmentPress).toBeUndefined();
  expect(mockNativeProps.onSelectionChange).toBeInstanceOf(Function);
  expect(mockNativeProps.onLinkPress).toBeInstanceOf(Function);
  await host.rerender(page('webview'));
  expect(mockDomProps.segmentTapEnabled).toBe(false);
  expect(mockDomProps.onTextSelected).toBeInstanceOf(Function);
  expect(mockDomProps.segmentParagraphs).toBeUndefined();
  await act(() => mockDomProps.onSegmentPress?.(segment.pid, nodeId));
  expect(host.queryByTestId('segment-discussion-sheet')).toBeNull();
  await host.rerender(page('native-v2', 'article'));
  expect(mockNativeProps.onSegmentPress).toBeUndefined();
  await host.rerender(page('webview', 'article'));
  expect(mockDomProps.segmentTapEnabled).toBe(false);
  mockSegmentTapEnabled = true;
  await host.rerender(page('native-v2'));
  await host.rerender(page('webview'));
  await act(() => mockDomProps.onSegmentPress?.(segment.pid, nodeId));
  expect(host.getByTestId('segment-sheet-comment-heading').props.children).toBe(
    '2 条划线评论',
  );
  await host.unmount();
  client.clear();
});

it('offers working copy, reaction and comments actions for a visual highlight with exact API metadata', async () => {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
  });
  const page = (info: ZhihuSegmentInfo) => (
    <QueryClientProvider client={client}>
      <ZhihuContent
        content={sourceHtml}
        segmentInfos={[info]}
        objectId="42"
        type="answer"
      />
    </QueryClientProvider>
  );
  const host = await render(page(segment));
  const document = normalizeZhihuDocument(sourceHtml, {
    documentId: 'answer:42',
    segmentInfos: [segment],
  }).document;
  const run = [...walkZhihuDocument(document)].find(
    (node) => node.type === 'segmentHighlight',
  );
  if (run?.type !== 'segmentHighlight') throw new Error('Missing highlight');
  const tapHighlight = () =>
    act(() => {
      mockNativeProps.onSegmentPress?.(
        {
          nodeId: run.id,
          paragraphId: 'p-one',
          start: 1,
          end: 4,
          text: '乙😀',
          segment: run,
        },
        document,
      );
    });
  await tapHighlight();
  expect(host.getByTestId('segment-discussion-sheet')).toBeTruthy();
  expect(host.getByTestId('segment-sheet-composer')).toBeTruthy();
  const copy = host.getByTestId('segment-sheet-copy');
  const openFull = host.getByTestId('segment-sheet-open-full');
  const like = host.getByTestId('segment-sheet-like');
  expect(like.props.accessibilityState?.disabled).toBeFalsy();
  await act(async () => {
    fireEvent.press(copy);
  });
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith('乙😀');
  await act(() => {
    fireEvent.press(openFull);
  });
  expect(mockPush).toHaveBeenCalledWith(
    '/comments/42?type=answer&segmentId=200&pid=p-one&startOffset=1&endOffset=4&text=%E4%B9%99%F0%9F%98%80',
  );
  // Reopen to verify like action
  await tapHighlight();
  await act(() => {
    fireEvent.press(host.getByTestId('segment-sheet-like'));
  });
  await waitFor(() => {
    expect(reactAnswerSegment).toHaveBeenCalledWith(
      '42',
      ['200'],
      '乙😀',
      'p-one',
      1,
      4,
    );
  });
  await waitFor(() => {
    expect(
      host.getByTestId('segment-sheet-like').props.accessibilityState.disabled,
    ).toBe(true);
  });
  mockPush.mockClear();
  await act(() => {
    fireEvent.press(host.getByTestId('segment-sheet-open-full'));
  });
  expect(mockPush).toHaveBeenCalledWith(
    expect.stringContaining('segmentId=200&'),
  );

  // A refresh may return the personal like without its own reaction ID.
  await host.rerender(
    page({
      ...segment,
      marks: [
        {
          ...segment.marks[0],
          master_seg_info: segment.marks[0].seg_info,
          seg_info: { is_like: true, like_count: 9, comment_count: 0 },
        },
      ],
    }),
  );
  await tapHighlight();
  expect(host.getByTestId('segment-sheet-composer')).toBeTruthy();
  expect(
    host.getByTestId('segment-sheet-like').props.accessibilityState.disabled,
  ).toBe(true);
  mockPush.mockClear();
  await act(() => {
    fireEvent.press(host.getByTestId('segment-sheet-open-full'));
  });
  expect(mockPush).toHaveBeenCalledWith(
    expect.stringContaining('segmentId=200&'),
  );
  await host.unmount();
  client.clear();
});

it.each([
  '<p data-pid="p-one">新正文<br>另一句</p>',
  '<p data-pid="p-one">甲乙😀丙</p><p data-pid="p-one">另一句</p>',
])(
  'ignores stale or paragraph-only WebView segment taps for ambiguous source %s',
  async (content) => {
    const client = new QueryClient();
    const page = (html: string) => (
      <QueryClientProvider client={client}>
        <ZhihuContent
          content={html}
          segmentInfos={[segment]}
          objectId="42"
          type="answer"
          renderer="webview"
        />
      </QueryClientProvider>
    );
    const host = await render(page(sourceHtml));
    const knownId = mockDomProps.segmentParagraphs?.get(segment.pid)
      ?.annotations[0].run.id;
    expect(knownId).toBeTruthy();
    await act(() => mockDomProps.onSegmentPress?.(segment.pid));
    expect(host.queryByTestId('segment-discussion-sheet')).toBeNull();
    await host.rerender(page(content));
    expect(mockDomProps.segmentParagraphs?.has(segment.pid)).toBe(false);
    await act(() => {
      mockDomProps.onSegmentPress?.(segment.pid);
      mockDomProps.onSegmentPress?.(segment.pid, knownId);
    });
    expect(host.queryByTestId('segment-discussion-sheet')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
    await host.unmount();
    client.clear();
  },
);

it.each(['native-v2', 'webview'] as const)(
  'reopens the original discussion after a like and undoes only the personal reaction in %s',
  async (renderer) => {
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    const { id, content, segment_infos } = likedFixture;
    const [paragraph] = segment_infos;
    const segmentInfos = [
      {
        ...paragraph,
        marks:
          renderer === 'webview'
            ? [...paragraph.marks].reverse()
            : paragraph.marks,
      },
    ];
    const host = await render(
      <QueryClientProvider client={client}>
        <ZhihuContent
          objectId={id}
          type="answer"
          content={content}
          segmentInfos={segmentInfos}
          renderer={renderer}
        />
      </QueryClientProvider>,
    );
    const document = normalizeZhihuDocument(content, {
      documentId: `answer:${id}`,
      segmentInfos,
    }).document;
    const runs = [...walkZhihuDocument(document)].filter(
      (node) => node.type === 'segment',
    );
    expect(runs).toHaveLength(1);
    const [run] = runs;
    await act(() => {
      if (renderer === 'webview') {
        const annotation = mockDomProps.segmentParagraphs?.get(paragraph.pid)
          ?.annotations[0];
        mockDomProps.onSegmentPress?.(paragraph.pid, annotation?.run.id);
      } else {
        mockNativeProps.onSegmentPress?.(
          {
            nodeId: run.id,
            paragraphId: paragraph.pid,
            start: 0,
            end: 24,
            text: paragraph.text,
            segment: run,
          },
          document,
        );
      }
    });
    expect(host.getByTestId('segment-discussion-sheet')).toBeTruthy();
    expect(segmentCommentCount(run)).toBe(4);
    expect(run.masterSegInfo?.is_like).toBe(true);
    expect(get).toHaveBeenCalledWith(
      expect.stringContaining('segment_id=200&'),
    );
    await fireEvent.press(host.getByTestId('segment-sheet-like'));
    await waitFor(() =>
      expect(unreactAnswerSegment).toHaveBeenCalledWith(id, ['300']),
    );
    await fireEvent.press(host.getByTestId('segment-sheet-open-full'));
    expect(mockPush).toHaveBeenCalledWith(
      expect.stringContaining('segmentId=200&'),
    );
    await host.unmount();
    client.clear();
  },
);

it('opens paragraph actions with comments for cross-paragraph (is_span) segments after a divider', async () => {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  const baseSegments = spanSegmentsFixture.segment_infos as ZhihuSegmentInfo[];
  const renderWithSegments = (segmentInfos: ZhihuSegmentInfo[]) => (
    <QueryClientProvider client={client}>
      <ZhihuContent
        content={spanSegmentsFixture.content}
        segmentInfos={segmentInfos}
        objectId={spanSegmentsFixture.id}
        type="answer"
      />
    </QueryClientProvider>
  );
  const host = await render(renderWithSegments(baseSegments));
  const document = normalizeZhihuDocument(spanSegmentsFixture.content, {
    documentId: `answer:${spanSegmentsFixture.id}`,
    segmentInfos: baseSegments,
  }).document;
  const compiled = compileZhihuDocument(document, {
    fontSize: 17,
    lineHeight: 25,
  });
  const flows = compiled.parts.filter((part) => part.type === 'flow');
  expect(flows).toHaveLength(2);
  const trailingFlow = flows[1].flow;
  const trailingDecoration = trailingFlow.decorations.at(-1);
  if (!trailingDecoration?.actionId)
    throw new Error('Missing trailing span decoration');
  const trailingRun = [...walkZhihuDocument(document)].find(
    (node) =>
      node.type === 'segment' && node.id === trailingDecoration.actionId,
  );
  if (trailingRun?.type !== 'segment')
    throw new Error('Missing trailing span segment run');
  const mapped = mapRichTextSelection(
    trailingFlow,
    trailingDecoration.start,
    trailingDecoration.end,
  );
  if (!mapped) throw new Error('Missing trailing span mapping');

  await act(() => {
    mockNativeProps.onSegmentPress?.(
      {
        nodeId: trailingRun.id,
        paragraphId: mapped.start.paragraphId,
        start: mapped.start.offset,
        end: mapped.end.offset,
        text: mapped.text,
        segment: trailingRun,
      },
      document,
    );
  });

  expect(mockActionSheetTitle).toBeUndefined();
  expect(host.getByTestId('segment-discussion-sheet')).toBeTruthy();
  expect(host.queryByTestId('segment-sheet-composer')).toBeNull();
  const like = host.getByTestId('segment-sheet-like');
  expect(like.props.accessibilityState?.disabled).toBe(true);
  expect(host.getByText('347 赞同')).toBeTruthy();
  expect(host.getByTestId('segment-sheet-comment-heading').props.children).toBe(
    '14 条划线评论',
  );

  await act(() => {
    fireEvent.press(host.getByTestId('segment-sheet-open-full'));
  });
  expect(mockPush).toHaveBeenCalledWith(
    `/comments/${spanSegmentsFixture.id}?type=answer&segmentId=2102043390892427253%2C2096967513510778584%2C2087094326274830630&text=${encodeURIComponent(mapped.text)}`,
  );
  expect(mockPush.mock.calls[0]?.[0]).not.toContain('pid=');
  expect(mockPush.mock.calls[0]?.[0]).not.toContain('startOffset=');
  expect(mockPush.mock.calls[0]?.[0]).not.toContain('endOffset=');
  expect(reactAnswerSegment).not.toHaveBeenCalled();

  const likedSegments = baseSegments.map((info) =>
    info.pid === mapped.start.paragraphId
      ? {
          ...info,
          marks: info.marks.map((mark) =>
            mark.seg_info
              ? { ...mark, seg_info: { ...mark.seg_info, is_like: true } }
              : mark,
          ),
        }
      : info,
  );
  await host.rerender(renderWithSegments(likedSegments));
  const likedDoc = normalizeZhihuDocument(spanSegmentsFixture.content, {
    documentId: `answer:${spanSegmentsFixture.id}`,
    segmentInfos: likedSegments,
  }).document;
  const likedRun = [...walkZhihuDocument(likedDoc)].find(
    (node) =>
      node.type === 'segment' && node.paragraphId === mapped.start.paragraphId,
  );
  if (likedRun?.type !== 'segment') throw new Error('Missing liked span run');

  await act(() => {
    mockNativeProps.onSegmentPress?.(
      {
        nodeId: likedRun.id,
        paragraphId: mapped.start.paragraphId,
        start: mapped.start.offset,
        end: mapped.end.offset,
        text: mapped.text,
        segment: likedRun,
      },
      likedDoc,
    );
  });

  const unlike = host.getByTestId('segment-sheet-like');
  expect(unlike.props.accessibilityState?.disabled).toBeFalsy();
  await act(() => {
    fireEvent.press(unlike);
  });
  await waitFor(() => {
    expect(unreactAnswerSegment).toHaveBeenCalledWith(spanSegmentsFixture.id, [
      '2102043390892427253',
      '2096967513510778584',
      '2087094326274830630',
    ]);
  });

  await host.unmount();
  client.clear();
});

it('preserves liked state when unreactAnswerSegment resolves with success: false', async () => {
  jest
    .mocked(unreactAnswerSegment)
    .mockResolvedValueOnce({ success: false } as Awaited<
      ReturnType<typeof unreactAnswerSegment>
    >);
  const likedSegment: ZhihuSegmentInfo = {
    ...segment,
    marks: [
      {
        ...segment.marks[0],
        seg_info: {
          ...segment.marks[0].seg_info,
          comment_count: 2,
          is_like: true,
          like_count: 5,
        },
      },
    ],
  };
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
  });
  const host = await render(
    <QueryClientProvider client={client}>
      <ZhihuContent
        content={sourceHtml}
        segmentInfos={[likedSegment]}
        objectId="42"
        type="answer"
      />
    </QueryClientProvider>,
  );
  const document = normalizeZhihuDocument(sourceHtml, {
    documentId: 'answer:42',
    segmentInfos: [likedSegment],
  }).document;
  const run = [...walkZhihuDocument(document)].find(
    (node) => node.type === 'segmentHighlight',
  );
  if (run?.type !== 'segmentHighlight') throw new Error('Missing highlight');
  await act(() => {
    mockNativeProps.onSegmentPress?.(
      {
        nodeId: run.id,
        paragraphId: 'p-one',
        start: 1,
        end: 4,
        text: '乙😀',
        segment: run,
      },
      document,
    );
  });

  await act(() => {
    fireEvent.press(host.getByTestId('segment-sheet-like'));
  });
  await waitFor(() => {
    expect(unreactAnswerSegment).toHaveBeenCalledTimes(1);
  });
  expect(host.getByText('5 赞同')).toBeTruthy();

  await host.unmount();
  client.clear();
});

it('expands the quote line limit when tapped and falls back to highlight comment_count when API omits totals', async () => {
  jest.mocked(apiClient.get).mockResolvedValueOnce({
    data: {
      data: [
        {
          id: 'c-1',
          content: '<p>一条评论</p>',
          created_time: 1700000000,
          like_count: 0,
          liked: false,
          child_comment_count: 0,
          author: {
            member: {
              id: 'u-1',
              name: '评论者',
              url_token: 'commenter',
              avatar_url: '',
              type: 'people',
            },
          },
        },
      ],
    },
  });
  const highlightWithCount: ZhihuSegmentInfo = {
    ...segment,
    marks: [
      {
        ...segment.marks[0],
        seg_info: {
          ...segment.marks[0].seg_info,
          is_like: false,
          like_count: 1,
          comment_count: 14,
        },
      },
    ],
  };
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const host = await render(
    <QueryClientProvider client={client}>
      <ZhihuContent
        content={sourceHtml}
        segmentInfos={[highlightWithCount]}
        objectId="42"
        type="answer"
      />
    </QueryClientProvider>,
  );
  const document = normalizeZhihuDocument(sourceHtml, {
    documentId: 'answer:42',
    segmentInfos: [highlightWithCount],
  }).document;
  const run = [...walkZhihuDocument(document)].find(
    (node) => node.type === 'segmentHighlight',
  );
  if (run?.type !== 'segmentHighlight') throw new Error('Missing highlight');
  await act(() => {
    mockNativeProps.onSegmentPress?.(
      {
        nodeId: run.id,
        paragraphId: 'p-one',
        start: 1,
        end: 4,
        text: '乙😀',
        segment: run,
      },
      document,
    );
  });

  await waitFor(() => {
    expect(apiClient.get).toHaveBeenCalled();
  });
  expect(host.getByTestId('segment-sheet-comment-heading').props.children).toBe(
    '14 条划线评论',
  );

  const quoteText = host.getByText('"乙😀"');
  expect(quoteText.props.numberOfLines).toBe(4);
  await act(() => {
    fireEvent.press(quoteText);
  });
  expect(host.getByText('"乙😀"').props.numberOfLines).toBeUndefined();

  await host.unmount();
  client.clear();
});
