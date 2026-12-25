import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import { createCommentV5, getAnswerCommentsV5 } from '@/api/zhihu';
import CommentScreen from '@/app/comments/[id]';
import type {
  CommentComposerSurface,
  CommentListItem,
} from '@/components/CommentSectionParts';

jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => ReactElement } }) =>
      options.headerRight?.() || null,
  },
  useLocalSearchParams: () => ({ id: '42', type: 'answer' }),
  useRouter: () => ({}),
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
jest.mock('@shopify/flash-list', () => ({
  FlashList: jest.requireActual('react-native').FlatList,
}));
jest.mock('@/api/client', () => ({ __esModule: true, default: {} }));
jest.mock('@/api/zhihu', () => ({
  createCommentV5: jest.fn(),
  getAnswerCommentsV5: jest.fn(),
}));
jest.mock('@/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('@/components/CommentSectionParts', () => {
  const { Button } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CommentComposerSurface: ({
      onSubmit,
    }: React.ComponentProps<typeof CommentComposerSurface>) => (
      <Button
        title="发布"
        onPress={() => onSubmit({ text: '合成回复', images: [] })}
      />
    ),
    CommentListItem: ({
      item,
      onPressReply,
    }: React.ComponentProps<typeof CommentListItem>) => (
      <Button title={`回复 ${item.id}`} onPress={() => onPressReply(item)} />
    ),
    CommentQuoteCard: () => null,
  };
});
jest.mock('@/components/CommentActionSheet', () => ({
  CommentActionSheet: () => null,
}));
jest.mock('@/components/surfaces/FloatingSurface', () => ({
  useIsLiquidGlassActive: () => false,
}));
jest.mock('@/components/Themed', () => {
  const { Text, View } = jest.requireActual('react-native');
  return { Text, View, useThemeColor: () => '#222' };
});
jest.mock('@/components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('@/features/adaptive-layout/PaneContext', () => ({
  usePaneDimensions: () => ({ width: 360 }),
  useOriginPane: () => undefined,
}));
jest.mock('@/hooks/useCommentKeyboardLayout', () => ({
  useCommentKeyboardLayout: () => ({}),
}));
jest.mock('@/store/useAuthStore', () => ({ getAuthSessionVersion: () => 7 }));

test.each([123, '123'])(
  'replying to comment %p refreshes its expanded replies',
  async (id) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.mocked(getAnswerCommentsV5).mockResolvedValue({
      data: [{ id, author: { member: { name: '合成作者' } } }],
      paging: { is_end: true },
    } as unknown as Awaited<ReturnType<typeof getAnswerCommentsV5>>);
    jest.mocked(createCommentV5).mockResolvedValue({});
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { gcTime: Infinity },
      },
    });
    // The expanded list always asks for replies by text id.
    client.setQueryData(['replies', '123'], { pages: [], pageParams: [] });
    client.setQueryData(['replies', '456'], { pages: [], pageParams: [] });
    const screen = await render(
      <QueryClientProvider client={client}>
        <CommentScreen />
      </QueryClientProvider>,
    );
    await fireEvent.press(await screen.findByText('回复 123'));
    await fireEvent.press(screen.getByText('发布'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(client.getQueryState(['replies', '123'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['replies', '456'])?.isInvalidated).toBe(false);
    alert.mockRestore();
    await screen.unmount();
    client.clear();
  },
);
