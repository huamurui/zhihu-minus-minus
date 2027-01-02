import { Stack } from 'expo-router';
import { View as RNView, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BouncyButton } from '@/components/BouncyButton';
import { Icon } from '@/components/icons/Icon';
import { Section, SettingItem, SettingOptions } from '@/components/SettingItem';
import { Text, useThemeColor } from '@/components/Themed';
import { ThemedSwitch } from '@/components/ThemedSwitch';
import { useColorScheme } from '@/components/useColorScheme';
import { iconSize } from '@/constants/iconSize';
import { VideoDirectorySetting } from '@/features/video/VideoDirectorySetting';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useSettingsScreenOptions } from '@/hooks/useSettingsScreenOptions';
import {
  type DoubleTapAction,
  useSettingsStore,
} from '@/store/useSettingsStore';

const DOUBLE_TAP_ACTIONS: { value: DoubleTapAction; label: string }[] = [
  { value: 'off', label: '关闭' },
  { value: 'like', label: '点赞' },
  { value: 'comments', label: '评论区' },
];

export default function FeatureSettings() {
  const screenOptions = useSettingsScreenOptions('功能开关');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const canvasColor = useThemeColor({}, 'background');
  const chevronColor = useThemeColor({}, 'tabIconDefault');
  const {
    enableBrowseHistory,
    enableListPreload,
    enableParallelPaging,
    enablePrivateMessaging,
    doubleTapAction,
    updateSettings,
  } = useSettingsStore();

  return (
    <RNView style={[styles.container, { backgroundColor: canvasColor }]}>
      <Stack.Screen options={screenOptions} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 40 },
        ]}
      >
        <RNView style={styles.intro}>
          <Text style={styles.introTitle}>按需要开启附加能力</Text>
          <Text type="secondary" style={styles.introBody}>
            这些功能可能改变内容渲染、增加网络请求，或在设备上保存额外记录；关闭后不会影响基础阅读。
          </Text>
        </RNView>

        <Section title="阅读与记录" colorScheme={colorScheme}>
          <SettingItem
            label="记录浏览历史"
            icon="history"
            colorScheme={colorScheme}
          >
            <ThemedSwitch
              value={enableBrowseHistory}
              onValueChange={(value) =>
                updateSettings({ enableBrowseHistory: value })
              }
            />
          </SettingItem>
          <SettingItem
            label="列表预加载"
            icon="download"
            colorScheme={colorScheme}
            help="距列表底部约三屏时加载下一页，可能增加流量和耗电。"
          >
            <ThemedSwitch
              accessibilityLabel="列表预加载"
              value={enableListPreload}
              onValueChange={(value) =>
                updateSettings({ enableListPreload: value })
              }
            />
          </SettingItem>
          <SettingItem
            label="推荐流请求接力"
            icon="stack-2"
            colorScheme={colorScheme}
            help="登录后，推荐流提前准备下一页，可能增加流量消耗。开启列表预加载时，接力自动暂停。"
          >
            <ThemedSwitch
              accessibilityLabel="推荐流请求接力"
              value={enableParallelPaging}
              onValueChange={(value) =>
                updateSettings({ enableParallelPaging: value })
              }
            />
          </SettingItem>
          <BouncyButton
            onPress={() => router.push('/settings/appearance')}
            accessibilityRole="button"
          >
            <SettingItem
              label="正文排版"
              icon="typography"
              colorScheme={colorScheme}
            >
              <Icon
                name="chevron-right"
                size={iconSize.compact}
                color={chevronColor}
              />
            </SettingItem>
          </BouncyButton>
          <SettingItem
            label="双击正文"
            icon="hand-finger"
            colorScheme={colorScheme}
          >
            <SettingOptions
              accessibilityLabel="双击正文"
              options={DOUBLE_TAP_ACTIONS}
              value={doubleTapAction}
              onChange={(value) => updateSettings({ doubleTapAction: value })}
            />
          </SettingItem>
        </Section>

        <VideoDirectorySetting colorScheme={colorScheme} />

        <Section title="沟通" colorScheme={colorScheme}>
          <SettingItem
            label="启用私信功能（不建议）"
            icon="messages"
            colorScheme={colorScheme}
          >
            <ThemedSwitch
              value={enablePrivateMessaging}
              onValueChange={(value) =>
                updateSettings({ enablePrivateMessaging: value })
              }
            />
          </SettingItem>
        </Section>
      </ScrollView>
    </RNView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 12, paddingVertical: 16 },
  intro: { paddingHorizontal: 4, marginBottom: 24 },
  introTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  introBody: { fontSize: 14, lineHeight: 22 },
});
