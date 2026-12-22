import { renderHook } from '@testing-library/react-native';
import { useReadingInset } from '../src/hooks/useReadingInset';
import { useSettingsStore } from '../src/store/useSettingsStore';

let mockWidth = 360;
let mockFontScale = 1;
jest.mock('../src/features/adaptive-layout/PaneContext', () => ({
  usePaneDimensions: () => ({
    width: mockWidth,
    height: 800,
    fontScale: mockFontScale,
  }),
}));

test.each([
  // Phones and narrow panes keep the whole width.
  [360, 1, 1, 0],
  [720, 1, 1, 0],
  // Wide screens centre a 720 column.
  [800, 1, 1, 40],
  [1280, 1, 1, 280],
  // Larger text gets a wider column, so a line keeps as many characters.
  [1280, 1, 1.5, 100],
  [1280, 1.5, 1, 100],
  [800, 1.3, 1, 0],
])(
  'width %d, system font %d, app font %d leaves %d on each side',
  async (width, fontScale, fontSizeScale, inset) => {
    mockWidth = width;
    mockFontScale = fontScale;
    useSettingsStore.setState({ fontSizeScale });
    const { result } = await renderHook(useReadingInset);
    expect(result.current).toBeCloseTo(inset);
    useSettingsStore.setState({ fontSizeScale: 1 });
  },
);
