import { fireEvent, render } from '@testing-library/react-native';
import { MyProfileBackdrop } from '../src/components/profile/MyProfileBackdrop';

jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));

const backdrop = (coverUrl?: string) => (
  <MyProfileBackdrop
    coverUrl={coverUrl}
    blurTarget={{ current: null }}
    backgroundColor="#ffffff"
  />
);
const covers = (host: Awaited<ReturnType<typeof render>>) =>
  host.queryAllByTestId('profile-cover', { includeHiddenElements: true });
const urls = (host: Awaited<ReturnType<typeof render>>) =>
  covers(host).map((image) => image.props.source.uri);

const first = 'https://pic1.example.com/cover.jpg';
const second = 'https://pic2.example.com/cover.jpg';

test('换封面地址时，旧图留到新图加载好为止', async () => {
  const host = await render(backdrop(first));
  await fireEvent(covers(host)[0], 'load');
  await host.rerender(backdrop(second));
  expect(urls(host)).toEqual([first, second]);
  await fireEvent(covers(host)[1], 'load');
  expect(urls(host)).toEqual([second]);
});

test('新图加载失败时保留旧图，没有封面时不留旧图', async () => {
  const host = await render(backdrop(first));
  await fireEvent(covers(host)[0], 'load');
  await host.rerender(backdrop(second));
  await fireEvent(covers(host)[1], 'error');
  expect(urls(host)).toEqual([first]);
  await host.rerender(backdrop(undefined));
  expect(urls(host)).toEqual([]);
});
