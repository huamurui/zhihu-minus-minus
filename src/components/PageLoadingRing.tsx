import { useWindowDimensions } from 'react-native';
import { View } from '@/components/Themed';
import { ThemedLoadingIndicator } from '@/components/ThemedLoadingIndicator';

const GAP_BELOW_HEADER = 40;
const GAP_ABOVE_BOTTOM = 120;

/**
 * The only loading ring of a page. It floats over the page at a fixed height,
 * so it stays put while the header and the list arrive one after the other.
 */
export function PageLoadingRing({
  clearOf = 0,
}: {
  /** Bottom of the header; the ring moves only if it would touch it. */
  clearOf?: number;
}) {
  const { height } = useWindowDimensions();
  const top = Math.min(
    Math.max(height / 2, clearOf + GAP_BELOW_HEADER),
    height - GAP_ABOVE_BOTTOM,
  );
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="正在加载"
      className="absolute left-0 right-0 items-center bg-transparent"
      style={{ top }}
    >
      <ThemedLoadingIndicator initial size={28} />
    </View>
  );
}
