import MaskedView from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TopBarRegionProbe } from '@/components/TopBarRegionProbe';
import { effects } from '@/constants/designTokens';
import type { TopBarRegion } from '@/modules/layout-region';
import { useThemeColor } from './Themed';

export function GradientMaskOverlay({ isDark }: { isDark: boolean }) {
  const insets = useSafeAreaInsets();
  const overlayColor = useThemeColor({}, 'contentOverlayStrong');
  // On iPhone Duo's inner display bars share the status items' row, so only the
  // strip above them is faded; fading the whole safe area would wash them out.
  const [topBarRegion, setTopBarRegion] = useState<TopBarRegion | null>(null);
  const statusHeight = Math.min(insets.top, topBarRegion?.top ?? insets.top);

  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
    >
      <TopBarRegionProbe onChange={setTopBarRegion} />
      {insets.top > 0 && (
        <MaskedView
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: statusHeight + 30,
            zIndex: 999,
          }}
          maskElement={
            <LinearGradient
              colors={effects.gradientMask.light}
              style={{ flex: 1 }}
            />
          }
        >
          <BlurView
            intensity={100}
            tint={isDark ? 'dark' : 'light'}
            style={{
              flex: 1,
              backgroundColor: overlayColor,
            }}
          />
        </MaskedView>
      )}
      {insets.bottom > 0 && (
        <MaskedView
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: insets.bottom + 30,
            zIndex: 999,
          }}
          maskElement={
            <LinearGradient
              colors={effects.gradientMask.dark}
              style={{ flex: 1 }}
            />
          }
        >
          <BlurView
            intensity={100}
            tint={isDark ? 'dark' : 'light'}
            style={{
              flex: 1,
              backgroundColor: overlayColor,
            }}
          />
        </MaskedView>
      )}
    </View>
  );
}
