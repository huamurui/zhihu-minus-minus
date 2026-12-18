import { Slot } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';
import { useThemeColor } from '@/components/Themed';
import { useSettingsStore } from '@/store/useSettingsStore';

export function getNativeTabMinimizeBehavior(
  platformVersion: string | number,
): 'onScrollDown' | undefined {
  const majorVersion = Number.parseInt(String(platformVersion), 10);
  return Number.isFinite(majorVersion) && majorVersion >= 26
    ? 'onScrollDown'
    : undefined;
}

export default function NativeTabLayout() {
  const useNativeIOSBottomTabs = useSettingsStore(
    (state) => state.useNativeIOSBottomTabs,
  );
  const visibleTabs = useSettingsStore((state) => state.visibleTabs);
  const tintColor = useThemeColor({}, 'primary');
  const inactiveColor = useThemeColor({}, 'textSecondary');
  const borderColor = useThemeColor({}, 'contentBorder');
  const minimizeBehavior = getNativeTabMinimizeBehavior(Platform.Version);

  if (!useNativeIOSBottomTabs) {
    return <Slot />;
  }

  return (
    <NativeTabs
      minimizeBehavior={minimizeBehavior}
      tintColor={tintColor}
      shadowColor={borderColor}
      iconColor={{ default: inactiveColor, selected: tintColor }}
      labelStyle={{
        default: { color: inactiveColor },
        selected: { color: tintColor },
      }}
    >
      {/* Feed lists and the search overlay already account for the header and tab bar. */}
      <NativeTabs.Trigger
        name="index"
        disableScrollToTop
        disableAutomaticContentInsets
      >
        <NativeTabs.Trigger.Label>首页</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'house', selected: 'house.fill' }}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="publish"
        hidden={!visibleTabs.includes('publish')}
      >
        <NativeTabs.Trigger.Label>发布</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'plus', selected: 'plus.circle.fill' }}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>我的</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person', selected: 'person.fill' }}
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
