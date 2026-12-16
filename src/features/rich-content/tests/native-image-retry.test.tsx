import { fireEvent, render, screen } from '@testing-library/react-native';
import type { RichTextNativeViewProps } from '../../../../modules/zhihu-rich-text';
import { ZhihuNativeContent } from '../components/ZhihuNativeContent';
import type { RichTextFlow } from '../richText';

jest.mock('../../../utils/nativeImageViewer', () => ({
  isNativeImageViewerAvailable: () => true,
  cropLongImage: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../../../modules/zhihu-rich-text', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  const native =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    isRichTextNativeAvailable: () => true,
    RichTextNativeView: (props: RichTextNativeViewProps) => {
      const flow = JSON.parse(props.flowJson) as RichTextFlow;
      return react.createElement(native.Text, null, flow.text);
    },
  };
});
jest.mock('../../../components/Themed', () => ({
  useRuntimeThemeColors: () => ({
    text: '#111111',
    textSecondary: '#666666',
    link: '#0066ff',
    backgroundSecondary: '#eeeeee',
    border: '#dddddd',
  }),
}));
jest.mock('../../../store/useSettingsStore', () => ({
  useSettingsStore: () => ({
    fontSizeScale: 1,
    lineHeightScale: 1.5,
    imageLoadingMode: 'auto',
  }),
}));
jest.mock('react-native-svg', () => ({ SvgUri: () => null }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

const GIF = 'https://pic1.zhimg.com/v2-0123456789abcdef0123456789abcdef.gif';
const FIGURE = `<figure><img src="data:image/svg+xml;utf8,&lt;svg/&gt;" data-actualsrc="${GIF}" data-rawwidth="1229" data-rawheight="757"></figure>`;
const HIDDEN = { includeHiddenElements: true };

async function renderImage(onImagePress = jest.fn()) {
  await render(
    <ZhihuNativeContent
      content={FIGURE}
      objectId="image-retry"
      type="answer"
      renderFallback={() => null}
      onImagePress={onImagePress}
    />,
  );
  for (const testID of ['native-content-layout', 'native-content-body']) {
    const view = screen.getAllByTestId(testID, HIDDEN).at(-1);
    if (!view) throw new Error(`Missing ${testID}`);
    await fireEvent(view, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 0 } },
    });
  }
  return onImagePress;
}

function image() {
  return screen.getByTestId('native-image', HIDDEN);
}

test('a failed image load is retried once with a fresh image view', async () => {
  await renderImage();
  const first = image();
  await fireEvent(first, 'error');
  const retried = image();
  expect(retried).not.toBe(first);
  expect(screen.queryByText('图片加载失败，点击重试', HIDDEN)).toBeNull();
});

test('after the automatic retry fails, tapping the placeholder loads the image again', async () => {
  const onImagePress = await renderImage();
  await fireEvent(image(), 'error');
  await fireEvent(image(), 'error');
  expect(screen.queryByTestId('native-image', HIDDEN)).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: '重新加载图片', ...HIDDEN }),
  );
  expect(image()).toBeTruthy();
  expect(onImagePress).not.toHaveBeenCalled();
});

test('a reloaded image gets one more automatic retry before the placeholder returns', async () => {
  await renderImage();
  await fireEvent(image(), 'error');
  await fireEvent(image(), 'error');
  await fireEvent.press(
    screen.getByRole('button', { name: '重新加载图片', ...HIDDEN }),
  );
  await fireEvent(image(), 'error');
  expect(image()).toBeTruthy();
  await fireEvent(image(), 'error');
  expect(screen.getByText('图片加载失败，点击重试', HIDDEN)).toBeTruthy();
});
