import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { createAnswerSegmentComment, getSegmentComments } from '@/api/zhihu';
import CommentScreen from '@/app/comments/[id]';
import type { CommentComposer } from '@/components/CommentComposer';
import { CommentComposerSurface } from '@/components/CommentSectionParts';
import { showToast } from '@/utils/toast';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({
    id: '42',
    type: 'answer',
    segmentId: '200,300',
    text: '知识点',
    pid: 'p-one',
    startOffset: '0',
    endOffset: '3',
  }),
  useRouter: () => ({}),
}));
jest.mock('expo-glass-effect', () => ({
  GlassContainer: jest.requireActual('react-native').View,
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));
jest.mock('@/api/client', () => ({ __esModule: true, default: {} }));
jest.mock('@/api/zhihu', () => ({
  createAnswerSegmentComment: jest.fn(),
  getSegmentComments: jest.fn(),
  parseAnswerSegmentCommentContext: jest.requireActual('@/api/zhihu/comment')
    .parseAnswerSegmentCommentContext,
  parseAnswerSegmentCommentTarget: jest.requireActual('@/api/zhihu/comment')
    .parseAnswerSegmentCommentTarget,
}));
jest.mock('@/components/CommentComposer', () => ({
  CommentComposer: ({
    onSubmit,
  }: React.ComponentProps<typeof CommentComposer>) => {
    const { Button } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return (
      <Button
        title="发布评论"
        onPress={() => onSubmit({ text: '合成评论', images: [] })}
      />
    );
  },
}));
jest.mock('@/components/BouncyButton', () => ({ BouncyButton: () => null }));
jest.mock('@/components/CommentActionSheet', () => ({
  CommentActionSheet: () => null,
}));
jest.mock('@/components/CommentContent', () => ({
  CommentContent: () => null,
}));
jest.mock('@/components/LikeButton', () => ({ LikeButton: () => null }));
jest.mock('@/components/StableAvatar', () => ({ StableAvatar: () => null }));
const mockGlass = jest.fn(() => false);
jest.mock('@/components/surfaces/FloatingSurface', () => ({
  FloatingSurface: jest.requireActual('react-native').View,
  useIsLiquidGlassActive: () => mockGlass(),
}));
jest.mock('@/components/Themed', () => {
  const { Text, View } = jest.requireActual('react-native');
  return { Text, View, useThemeColor: () => '#222' };
});
jest.mock('@/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('@/features/adaptive-layout/PaneContext', () => ({
  useOriginPane: () => null,
  usePaneDimensions: () => ({ width: 360 }),
}));
jest.mock('@/hooks/useCommentKeyboardLayout', () => ({
  useCommentKeyboardLayout: () => ({}),
}));
jest.mock('@/store/useAuthStore', () => ({ getAuthSessionVersion: () => 7 }));
jest.mock('@/utils/toast', () => ({ showToast: jest.fn() }));

test('posting a segment comment refreshes the list and keeps only its session count invalidated after a late response', async () => {
  jest.mocked(getSegmentComments).mockResolvedValue({ data: [] });
  jest.mocked(createAnswerSegmentComment).mockResolvedValue({});
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  const countKey = ['segment-comment-count', 7, '42', '200,300'];
  const otherSegment = ['segment-comment-count', 7, '42', '400'];
  const otherSession = ['segment-comment-count', 6, '42', '200,300'];
  for (const key of [countKey, otherSegment, otherSession]) {
    client.setQueryData(key, 1);
  }
  const { promise, resolve } = Promise.withResolvers<number>();
  const previousCount = client.prefetchQuery({
    queryKey: countKey,
    queryFn: () => promise,
  });
  const screen = await render(
    <QueryClientProvider client={client}>
      <CommentScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(getSegmentComments).toHaveBeenCalledTimes(1));
  await fireEvent.press(screen.getByText('发布评论'));
  await waitFor(() => expect(getSegmentComments).toHaveBeenCalledTimes(2));
  await act(async () => {
    resolve(1);
    await previousCount;
  });
  expect(createAnswerSegmentComment).toHaveBeenCalledWith(
    expect.objectContaining({ answerId: '42', segmentIds: ['200', '300'] }),
    expect.stringContaining('合成评论'),
    undefined,
  );
  // 发布成功只提示一下，不用再点确定。
  expect(showToast).toHaveBeenCalledWith('发布成功喵！');
  expect(alert).not.toHaveBeenCalled();
  expect(client.getQueryState(countKey)?.isInvalidated).toBe(true);
  expect(client.getQueryState(otherSegment)?.isInvalidated).toBe(false);
  expect(client.getQueryState(otherSession)?.isInvalidated).toBe(false);
  alert.mockRestore();
  await screen.unmount();
  client.clear();
});

test.each([
  [true, true],
  [false, true],
  [true, false],
])(
  '回复框只在玻璃可用且可发言时响应按压 (glass=%s, enabled=%s)',
  async (glass, enabled) => {
    mockGlass.mockReturnValue(glass);
    const host = await render(
      <CommentComposerSurface
        canPostComment={enabled}
        disabledHint="暂不可回复"
        inputRef={{ current: null }}
        inputText=""
        isSubmitting={false}
        onChangeText={jest.fn()}
        onSubmit={jest.fn()}
        onCancelReply={jest.fn()}
      />,
    );
    const surface = host.container.queryAll(
      (node) => node.props.glassStyle === 'regular',
    )[0];
    expect(surface.props.isInteractive).toBe(glass && enabled);
    expect(host.getByText(enabled ? '发布评论' : '暂不可回复')).toBeTruthy();
    await host.unmount();
    mockGlass.mockReturnValue(false);
  },
);
