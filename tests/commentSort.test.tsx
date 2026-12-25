import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { getAnswerCommentsV5 } from '@/api/zhihu';
import CommentScreen from '@/app/comments/[id]';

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
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));
jest.mock('@/api/client', () => ({ __esModule: true, default: {} }));
jest.mock('@/api/zhihu', () => ({ getAnswerCommentsV5: jest.fn() }));
jest.mock('@/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('@/components/CommentSectionParts', () => ({
  CommentComposerSurface: () => null,
  CommentListItem: () => null,
  CommentQuoteCard: () => null,
}));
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

test('both comment orders are offered at once and the chosen one is requested', async () => {
  const load = jest.mocked(getAnswerCommentsV5);
  load.mockResolvedValue({
    data: [],
    paging: { is_end: true },
  } as unknown as Awaited<ReturnType<typeof getAnswerCommentsV5>>);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const screen = await render(
    <QueryClientProvider client={client}>
      <CommentScreen />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(load).toHaveBeenLastCalledWith('42', 20, '', 'score'),
  );
  expect(screen.getByRole('button', { name: '默认' })).toBeSelected();
  await fireEvent.press(screen.getByRole('button', { name: '最新' }));
  await waitFor(() =>
    expect(load).toHaveBeenLastCalledWith('42', 20, '', 'ts'),
  );
  expect(screen.getByRole('button', { name: '最新' })).toBeSelected();
  expect(screen.getByRole('button', { name: '默认' })).not.toBeSelected();
  await screen.unmount();
  client.clear();
});
