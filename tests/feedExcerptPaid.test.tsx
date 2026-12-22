import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { FeedExcerpt } from '../src/components/FeedExcerpt';

jest.mock('../src/features/rich-content', () => ({ LinkCard: () => null }));
jest.mock('../src/features/adaptive-layout/usePaneRouter', () => ({
  usePaneRouter: () => ({ push: jest.fn() }),
}));

test('an excerpt without a title carries the paid mark itself', async () => {
  const host = await render(<FeedExcerpt html="<p>试读内容</p>" paid />);
  expect(host.getByText('付费 试读内容')).toBeTruthy();
  // A line height of its own would squeeze the whole paragraph on Android.
  const mark = StyleSheet.flatten(host.getByText('付费 ').props.style);
  expect(mark.lineHeight).toBeUndefined();
  await host.rerender(<FeedExcerpt html="<p>普通内容</p>" />);
  expect(host.getByText('普通内容')).toBeTruthy();
});
