import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { OverflowScrollView } from '../components/OverflowScrollView';

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: jest.requireActual('react-native').View,
}));

test('fades the right edge only while there is more to see', async () => {
  const host = await render(
    <OverflowScrollView fadeColor="#ffffff">
      <Text>表格</Text>
    </OverflowScrollView>,
  );
  const scroll = host.getByText('表格');
  const layout = (width: number) =>
    fireEvent(scroll, 'layout', { nativeEvent: { layout: { width } } });
  const scrollTo = (x: number) =>
    fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x, y: 0 } } });
  const faded = () => host.queryByTestId('overflow-fade') !== null;

  expect(faded()).toBe(false);
  await layout(300);
  await fireEvent(scroll, 'contentSizeChange', 300, 80);
  expect(faded()).toBe(false);
  await fireEvent(scroll, 'contentSizeChange', 500, 80);
  expect(faded()).toBe(true);
  await scrollTo(120);
  expect(faded()).toBe(true);
  await scrollTo(200);
  expect(faded()).toBe(false);
  // Rotated to a narrower page.
  await layout(200);
  expect(faded()).toBe(true);
});
