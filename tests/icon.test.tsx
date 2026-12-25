import { act, render } from '@testing-library/react-native';
import * as Font from 'expo-font';
import { StyleSheet } from 'react-native';
import { glyphMap } from '../src/components/icons/glyphMap';
import { Icon } from '../src/components/icons/Icon';

jest.mock('expo-font', () => ({ isLoaded: jest.fn(), loadAsync: jest.fn() }));

const isLoaded = jest.mocked(Font.isLoaded);
const loadAsync = jest.mocked(Font.loadAsync);

test('字体没加载好时只占位置，加载好后再显示图标', async () => {
  isLoaded.mockReturnValue(false);
  let finish = () => {};
  loadAsync.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const host = await render(
    <Icon testID="icon" name="star" size={20} color="#123456" />,
  );
  const icon = host.getByTestId('icon', { includeHiddenElements: true });
  expect(icon).toHaveTextContent('');
  expect(StyleSheet.flatten(icon.props.style)).toMatchObject({
    width: 20,
    height: 20,
    lineHeight: 20,
    color: '#123456',
  });
  await act(async () => finish());
  expect(icon).toHaveTextContent(String.fromCodePoint(glyphMap.star));
});

test('字体读不出来时留空，不报错', async () => {
  isLoaded.mockReturnValue(false);
  loadAsync.mockRejectedValue(new Error('读不出来'));
  const host = await render(
    <Icon testID="icon" name="star" size={20} color="#123456" />,
  );
  expect(
    host.getByTestId('icon', { includeHiddenElements: true }),
  ).toHaveTextContent('');
});

test('图标不跟着系统字号放大，朗读时跳过', async () => {
  isLoaded.mockReturnValue(true);
  const host = await render(
    <Icon testID="icon" name="star" size={20} color="#123456" />,
  );
  const icon = host.getByTestId('icon', { includeHiddenElements: true });
  expect(icon).toHaveTextContent(String.fromCodePoint(glyphMap.star));
  expect(icon.props).toMatchObject({
    accessible: false,
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no',
    allowFontScaling: false,
  });
});

test('写了说明的图标可以朗读', async () => {
  isLoaded.mockReturnValue(true);
  const host = await render(
    <Icon name="star" size={20} color="#123456" accessibilityLabel="已收藏" />,
  );
  expect(host.getByLabelText('已收藏').props).toMatchObject({
    accessibilityElementsHidden: false,
    importantForAccessibility: 'auto',
  });
});
