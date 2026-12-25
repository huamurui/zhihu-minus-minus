import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react-native';
import { getAnswer } from '../../../api/zhihu/answer';
import { FeedExcerpt } from '../../../components/FeedExcerpt';
import { LinkCard } from '../components/ZhihuContent';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-clipboard', () => ({}));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('@/api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('../../../api/zhihu/answer', () => ({ getAnswer: jest.fn() }));
jest.mock('../../../api/zhihu/article', () => ({ getArticle: jest.fn() }));
jest.mock('../../../api/zhihu/pin', () => ({ getPin: jest.fn() }));
jest.mock('../../../api/zhihu/question', () => ({ getQuestion: jest.fn() }));
jest.mock('../../../features/adaptive-layout/PaneContext', () => ({
  usePaneActive: () => true,
}));
jest.mock('../../../features/adaptive-layout/usePaneRouter', () => ({
  usePaneRouter: () => ({ push: jest.fn() }),
}));
jest.mock('../../../components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));
jest.mock('../../../components/ImageActionBottomSheet', () => ({}));
jest.mock('../../../components/ImagePreviewModal', () => ({}));
jest.mock('../../../components/overlays/ActionSheet', () => ({}));
jest.mock('../../../components/overlays/ScreenOverlay', () => ({}));
jest.mock('../components/SegmentDiscussionSheet', () => ({}));
jest.mock('../components/SelectionActions', () => ({}));
jest.mock('../components/SelectionCommentSheet', () => ({}));
jest.mock('../components/ZhihuDOMContent', () => () => null);
jest.mock('../components/ZhihuNativeContent', () => ({}));
jest.mock('../../rich-content', () => ({
  LinkCard: jest.requireActual('../components/ZhihuContent').LinkCard,
}));
jest.mock('../../../components/Themed', () => {
  const native = jest.requireActual('react-native');
  return {
    Text: native.Text,
    View: native.View,
    useRuntimeThemeColors: () => ({ link: '#00f' }),
    useThemeColor: () => '#222',
  };
});
jest.mock('../../../components/useColorScheme', () => ({
  useColorScheme: () => 'light',
}));
jest.mock('../../../store/useSettingsStore', () => ({
  useSettingsStore: Object.assign(() => undefined, { getState: () => ({}) }),
}));

const url = 'https://www.zhihu.com/question/1/answer/2';
const card = { url, onPress: jest.fn(), surfaceColor: '#fff' } as const;

type Host = Awaited<ReturnType<typeof render>>;
/** 卡片高度由文字行决定，每一行是一个 Text。 */
const lines = (host: Host) =>
  host.container.queryAll((node) => node.type === 'Text');

let answer: { resolve(value: unknown): void; reject(error: Error): void };
let client: QueryClient;
const show = (element: React.ReactElement) =>
  render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);

beforeEach(() => {
  client = new QueryClient();
  jest.mocked(getAnswer).mockReturnValue(
    new Promise((resolve, reject) => {
      answer = { resolve, reject };
    }) as never,
  );
});
afterEach(() => client.clear());

test('作者和赞同数回来以后，卡片行数不变', async () => {
  const host = await show(
    <LinkCard {...card} title="标题" colorScheme="light" />,
  );
  const before = lines(host).length;
  await act(async () =>
    answer.resolve({ author: { name: '作者' }, voteup_count: 564 }),
  );
  await waitFor(() => expect(host.getByText('564 赞同 · 作者')).toBeTruthy());
  expect(lines(host)).toHaveLength(before);
});

test('查不到内容时卡片行数也不变', async () => {
  const host = await show(
    <LinkCard {...card} title="标题" colorScheme="light" />,
  );
  const before = lines(host).length;
  await act(async () => answer.reject(new Error('404')));
  expect(host.getByText('知乎内容')).toBeTruthy();
  expect(lines(host)).toHaveLength(before);
});

test('标题是后来才查到的，只占原来网址那一行', async () => {
  const host = await show(<LinkCard {...card} colorScheme="light" />);
  expect(host.getByText(url).props.numberOfLines).toBe(1);
  await act(async () => answer.resolve({ question: { title: '很长的标题' } }));
  await waitFor(() => expect(host.getByText('很长的标题')).toBeTruthy());
  expect(host.getByText('很长的标题').props.numberOfLines).toBe(1);
});

test('查到的封面不会再把卡片撑高', async () => {
  const host = await show(
    <LinkCard {...card} title="标题" colorScheme="light" />,
  );
  await act(async () =>
    answer.resolve({
      author: { name: '作者' },
      cover_url: 'https://example.invalid/cover.png',
    }),
  );
  await waitFor(() => expect(host.getByText('作者')).toBeTruthy());
  expect(host.container.queryAll((node) => node.type === 'Image')).toHaveLength(
    0,
  );
});

test('知乎拿截断的网址当标题时，显示完整域名和网页的位置', async () => {
  const host = await show(
    <LinkCard
      {...card}
      url="https://digitallibrary.un.org/record/1306883?ln=en"
      title="digitallibrary.un.org/r..."
      cardInfo={{ display: { title: 'digitallibrary.un.org/r...' } }}
      colorScheme="light"
    />,
  );
  expect(host.getByText('digitallibrary.un.org')).toBeTruthy();
  expect(host.getByText('record/1306883')).toBeTruthy();
  // 和有标题的外部卡片一样高。
  const titled = await show(
    <LinkCard
      {...card}
      url="https://example.com/a"
      title="一篇报告"
      colorScheme="light"
    />,
  );
  expect(lines(host)).toHaveLength(lines(titled).length);
});

test('外部链接自带真标题时照常显示', async () => {
  const host = await show(
    <LinkCard
      {...card}
      url="https://example.com/a"
      title="一篇报告"
      colorScheme="light"
    />,
  );
  expect(host.getByText('一篇报告')).toBeTruthy();
  expect(host.getByText('外部链接')).toBeTruthy();
});

test('列表里的想法直接用自带的引用标题，不用等请求', async () => {
  const host = await show(
    <FeedExcerpt
      contentArray={[
        { type: 'text', content: '省流：不是' },
        { type: 'link_card', url, data_draft_title: '引用的标题' },
      ]}
    />,
  );
  expect(host.getByText('引用的标题')).toBeTruthy();
});
