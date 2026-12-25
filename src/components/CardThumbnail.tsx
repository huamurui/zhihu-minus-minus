import { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { iconSize } from '@/constants/iconSize';
import { useSettingsStore } from '@/store/useSettingsStore';
import { getCachedImageSource } from '@/utils/imageSource';
import { BouncyButton } from './BouncyButton';
import { Icon } from './icons/Icon';
import { Text, useThemeColor } from './Themed';

/**
 * 列表卡片右侧的小图，各页共用一个尺寸；开了无图模式时点一下才加载。图没出来前
 * 垫一层浅灰，取不到时留个图标，不在卡片上空出一块。
 */
export function CardThumbnail({ uri }: { uri: string }) {
  const manual = useSettingsStore(
    (state) => state.imageLoadingMode === 'manual',
  );
  const [requested, setRequested] = useState(false);
  const [failed, setFailed] = useState(false);
  const iconColor = useThemeColor({}, 'textTertiary');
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
  if (failed) {
    return (
      <View
        accessible
        accessibilityLabel="图片加载失败"
        className={`${frame} items-center justify-center`}
        style={{ backgroundColor }}
      >
        <Icon name="photo" size={iconSize.list} color={iconColor} />
      </View>
    );
  }
  return (
    <Animated.Image
      fadeDuration={0}
      source={getCachedImageSource(uri)}
      onError={() => setFailed(true)}
      className={frame}
      style={{ backgroundColor }}
    />
  );
}
