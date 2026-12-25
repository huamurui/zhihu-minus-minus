import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useRef, useState } from 'react';
import {
  ScrollView,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { withAlpha } from '@/utils/colorContrast';

interface OverflowScrollViewProps {
  /** The color behind the content; the edge fades into it. */
  fadeColor: string;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** Scrolls sideways; its right edge fades out while there is more to see. */
export function OverflowScrollView({
  fadeColor,
  style,
  contentContainerStyle,
  children,
}: OverflowScrollViewProps) {
  const metrics = useRef({ viewport: 0, content: 0, offset: 0 });
  const [hasMore, setHasMore] = useState(false);
  const update = (next: Partial<typeof metrics.current>) => {
    Object.assign(metrics.current, next);
    const { viewport, content, offset } = metrics.current;
    setHasMore(viewport > 0 && content - viewport - offset > EDGE_TOLERANCE);
  };

  return (
    <View style={[style, styles.clip]}>
      <ScrollView
        horizontal
        contentContainerStyle={contentContainerStyle}
        scrollEventThrottle={32}
        onLayout={({ nativeEvent }) =>
          update({ viewport: nativeEvent.layout.width })
        }
        onContentSizeChange={(content) => update({ content })}
        onScroll={({ nativeEvent }) =>
          update({ offset: nativeEvent.contentOffset.x })
        }
      >
        {children}
      </ScrollView>
      {hasMore ? (
        <LinearGradient
          testID="overflow-fade"
          pointerEvents="none"
          colors={[withAlpha(fadeColor, 0), fadeColor]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.fade}
        />
      ) : null}
    </View>
  );
}

const EDGE_TOLERANCE = 4;
const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  fade: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 36 },
});
