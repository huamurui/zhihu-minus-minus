import { usePaneDimensions } from '@/features/adaptive-layout/PaneContext';
import { useSettingsStore } from '@/store/useSettingsStore';

/** 一行约 40 个 17 号汉字，加上两侧原有边距；再宽，换行时就不容易找到下一行。 */
const READING_WIDTH = 720;

/** 宽屏上正文两侧各要留多少，让正文居中且不过宽；手机上为 0。 */
export function useReadingInset(): number {
  const { width, fontScale } = usePaneDimensions();
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  return Math.max(0, (width - READING_WIDTH * fontScale * fontSizeScale) / 2);
}
