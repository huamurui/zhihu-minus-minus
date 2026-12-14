import { Slot } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useThemeColor } from '@/components/Themed';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useTabBarMinimizeStore } from '@/store/useTabBarMinimizeStore';

// never 需要先提交到原生层才能让底栏展开，留出几帧再恢复
const MINIMIZE_RESTORE_DELAY_MS = 150;

export default function NativeTabLayout() {
  const useNativeIOSBottomTabs = useSettingsStore(
    (state) => state.useNativeIOSBottomTabs,
  );
  const visibleTabs = useSettingsStore((state) => state.visibleTabs);
  const tintColor = useThemeColor({}, 'primary');
  const inactiveColor = useThemeColor({}, 'textSecondary');
  const borderColor = useThemeColor({}, 'contentBorder');
  const expandedByScrollUp = useTabBarMinimizeStore(
    (state) => state.expandedByScrollUp,
  );
  const setExpandedByScrollUp = useTabBarMinimizeStore(
    (state) => state.setExpandedByScrollUp,
  );
  // 系统的 onScrollDown 只在回到顶部或点击时展开底栏；往回滚时短暂切到 never，
  // 让底栏立即展开，随后恢复 onScrollDown，下一次向下滚动照常缩小。
  useEffect(() => {
    if (!expandedByScrollUp) return;
    const timer = setTimeout(
      () => setExpandedByScrollUp(false),
      MINIMIZE_RESTORE_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [expandedByScrollUp, setExpandedByScrollUp]);
  const minimizeBehavior =
    Number(Platform.Version) >= 26
      ? expandedByScrollUp
        ? 'never'
        : 'onScrollDown'
      : undefined;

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
      <NativeTabs.Trigger name="index" disableScrollToTop>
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
