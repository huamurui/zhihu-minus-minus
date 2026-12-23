import { useState } from 'react';
import Animated from 'react-native-reanimated';
import { useSettingsStore } from '@/store/useSettingsStore';
import { getCachedImageSource } from '@/utils/imageSource';
import { BouncyButton } from './BouncyButton';
import { Text, useThemeColor } from './Themed';

/** 列表卡片右侧的小图，各页共用一个尺寸；开了无图模式时点一下才加载。 */
export function CardThumbnail({ uri }: { uri: string }) {
  const manual = useSettingsStore(
    (state) => state.imageLoadingMode === 'manual',
  );
  const [requested, setRequested] = useState(false);
  const backgroundColor = useThemeColor({}, 'controlBackground');
  const frame = 'w-[100px] h-[75px] rounded-md ml-2.5 mt-1';
  if (manual && !requested) {
    return (
      <BouncyButton
        accessibilityRole="button"
        accessibilityLabel="加载缩略图"
        onPress={() => setRequested(true)}
        className={`${frame} items-center justify-center`}
        style={{ backgroundColor }}
      >
        <Text type="secondary" className="text-xs">
          加载图片
        </Text>
      </BouncyButton>
    );
  }
  return (
    <Animated.Image
      fadeDuration={0}
      source={getCachedImageSource(uri)}
      className={frame}
    />
  );
}
