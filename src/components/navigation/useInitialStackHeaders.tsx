import type { NativeStackNavigationOptions } from 'expo-router/native-stack';
import { useContext, useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useIsLiquidGlassActive } from '@/components/surfaces/FloatingSurface';
import { shouldUseTwoPanes } from '@/features/adaptive-layout/layout';
import {
  DETAIL_NAVIGATION_HEIGHT,
  useDetailNavigationHeight,
} from '@/hooks/useDetailNavigationHeight';
import { useSettingsStore } from '@/store/useSettingsStore';
import { collectionAddItem, profileSearchItem } from './ProfileStackActions';
import { nativeBackOptions, nativeTitleWidth } from './StackHeaderRow';

const hidden = { headerShown: false };

// UIKit prepares push transitions before the destination's Stack.Screen layout
// effect attaches the live title and callbacks. Reserve the same items up front.
export function useInitialStackHeaders() {
  const glass = useIsLiquidGlassActive();
  const { width, fontScale } = useWindowDimensions();
  const mode = useSettingsStore((s) => s.largeScreenLayoutMode);
  const fontSizeScale = useSettingsStore((s) => s.fontSizeScale);
  const detailHeight = useDetailNavigationHeight();
  const insets = useContext(SafeAreaInsetsContext);
  const native = glass && !shouldUseTwoPanes(mode, width, insets);
  const fits =
    native &&
    nativeTitleWidth(
      width - (insets?.left ?? 0) - (insets?.right ?? 0),
      fontScale,
    ).fits;
  const reading = fits && detailHeight === DETAIL_NAVIGATION_HEIGHT;
  const search = fits && fontSizeScale <= 1.1;
  return useMemo(() => {
    const plain = (title: string) => nativeBackOptions(title, <View />);
    const more = (title: string) =>
      nativeBackOptions(title, <View />, undefined, true);
    const profile: NativeStackNavigationOptions = fits
      ? {
          ...plain('个人主页'),
          unstable_headerRightItems: () => [profileSearchItem()],
        }
      : hidden;
    const collections: NativeStackNavigationOptions = native
      ? {
          title: '我的收藏夹',
          unstable_headerRightItems: () => [collectionAddItem()],
        }
      : { title: '我的收藏夹' };
    return {
      question: reading ? more('问题') : hidden,
      answer: reading ? more('回答') : hidden,
      log: reading ? plain('问题日志') : hidden,
      article: reading ? more('正文') : hidden,
      guest: fits ? plain('内容预览') : hidden,
      stream: fits ? plain('最近发布') : hidden,
      search: search ? plain('搜索') : hidden,
      userSearch: search ? plain('搜索用户创作') : hidden,
      profile,
      collections,
    };
  }, [native, fits, reading, search]);
}
