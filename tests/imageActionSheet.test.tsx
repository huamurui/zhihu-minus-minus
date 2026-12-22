import { fireEvent, render } from '@testing-library/react-native';
import { ImageActionBottomSheet } from '../src/components/ImageActionBottomSheet';
import { shareImage } from '../src/utils/saveImage';

jest.mock('../src/utils/saveImage', () => ({
  copyImageUrl: jest.fn(),
  saveImageToGallery: jest.fn(),
  shareImage: jest.fn(),
}));
jest.mock('../src/components/overlays/ActionSheet', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    ActionSheet: ({
      options,
    }: {
      options: { key: string; label: string; onPress: () => void }[];
    }) =>
      options.map(({ key, label, onPress }) => (
        <Text key={key} testID="option" onPress={onPress}>
          {label}
        </Text>
      )),
  };
});

test('offers sharing the image itself first', async () => {
  const url = 'https://pic1.zhimg.com/v2-synthetic_720w.jpg';
  const host = await render(
    <ImageActionBottomSheet visible imageUrl={url} onClose={jest.fn()} />,
  );
  expect(
    host.getAllByTestId('option').map((option) => option.props.children),
  ).toEqual(['分享图片', '保存到系统相册', '复制图片链接']);
  await fireEvent.press(host.getByText('分享图片'));
  expect(shareImage).toHaveBeenCalledWith(url);
});
