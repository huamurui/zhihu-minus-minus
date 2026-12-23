import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import ChatScreen from '../src/app/chat/[id]';
import InboxScreen from '../src/app/inbox';
import { ProfileColumnCard } from '../src/components/profile/ProfileColumnCard';

jest.mock('expo-router', () => ({
  useNavigation: () => ({ setOptions: jest.fn() }),
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'other' }),
}));
jest.mock('@shopify/flash-list', () => ({
  FlashList: jest.requireActual('react-native').FlatList,
}));
jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => null,
}));
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../src/api/zhihu', () => ({}));
jest.mock('../src/store/useAuthStore', () => ({
  useAuthStore: (selector: (state: object) => unknown) =>
    selector({ cookies: 'synthetic', me: { id: 'me' } }),
}));
jest.mock('../src/hooks/useActiveScreen', () => ({
  useActiveScreen: () => false,
}));

const html = '<p>甲 &amp; 乙</p><p>第二段</p>';
const exact = { normalizer: (text: string) => text };

test('inbox folds HTML snippets into a readable preview', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  client.setQueryData(['inbox'], {
    pages: [
      {
        data: [
          {
            id: 'thread',
            participant: { id: 'other', name: '对方' },
            snippet: html,
            unread_count: 0,
            updated_time: 1700000000,
          },
        ],
        paging: { is_end: true },
      },
    ],
    pageParams: [''],
  });
  const host = await render(
    <QueryClientProvider client={client}>
      <InboxScreen />
    </QueryClientProvider>,
  );
  expect(host.getByText('甲 & 乙 第二段', exact)).toBeVisible();
  await host.unmount();
  client.clear();
});

test('chat keeps paragraph breaks in text messages', async () => {
  const client = new QueryClient();
  client.setQueryData(['chat-history', 'me', 'other'], {
    pages: [
      {
        data: [
          {
            info: {
              id: 'msg',
              content_type: 0,
              user_type: 'sender',
              text: html,
            },
            sender: { id: 'other' },
            receiver: { id: 'me' },
          },
        ],
        paging: { is_end: true },
      },
    ],
    pageParams: [''],
  });
  const host = await render(
    <QueryClientProvider client={client}>
      <ChatScreen />
    </QueryClientProvider>,
  );
  expect(host.getByText('甲 & 乙\n第二段', exact)).toBeVisible();
  await host.unmount();
  client.clear();
});

test('profile column cards show visible intro text or fall back to the excerpt', async () => {
  const column = {
    type: 'column' as const,
    id: 'column',
    title: '专栏',
    intro: html,
    excerpt: '<p>备用 &amp; 简介</p>',
  };
  const host = await render(<ProfileColumnCard column={column} />);
  expect(host.getByText('甲 & 乙 第二段', exact)).toBeVisible();
  await host.rerender(
    <ProfileColumnCard column={{ ...column, intro: '<p><br></p>' }} />,
  );
  expect(host.getByText('备用 & 简介')).toBeVisible();
});
