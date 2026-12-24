import { Directory } from 'expo-file-system';
import { Platform, StyleSheet, View } from 'react-native';
import { BouncyButton } from '@/components/BouncyButton';
import { Icon } from '@/components/icons/Icon';
import { Section, SettingItem, SettingOptions } from '@/components/SettingItem';
import { Text, useThemeColor } from '@/components/Themed';
import { iconSize } from '@/constants/iconSize';
import { useSettingsStore } from '@/store/useSettingsStore';
import { describeDirectory } from './videoFile';

const TARGETS = [
  { value: 'album', label: '相册' },
  { value: 'directory', label: '指定目录' },
] as const;

/** 下载的视频存到哪里。只有安卓能长期记住目录授权，iOS 固定存相册。 */
export function VideoDirectorySetting({
  colorScheme,
}: {
  colorScheme: 'light' | 'dark';
}) {
  const chevronColor = useThemeColor({}, 'tabIconDefault');
  const { videoDirectory, updateSettings } = useSettingsStore();
  if (Platform.OS !== 'android') return null;

  const pick = async () => {
    try {
      const { uri } = await Directory.pickDirectoryAsync(
        videoDirectory ?? undefined,
      );
      if (uri) updateSettings({ videoDirectory: uri });
    } catch {
      // 没选就返回，保持原来的设置。
    }
  };
  const label = videoDirectory && describeDirectory(videoDirectory);

  return (
    <Section title="下载" colorScheme={colorScheme}>
      <SettingItem
        label="视频保存到"
        icon="player-play"
        colorScheme={colorScheme}
      >
        <SettingOptions
          accessibilityLabel="视频保存到"
          options={TARGETS}
          value={videoDirectory ? 'directory' : 'album'}
          onChange={(value) => {
            if (value === 'directory') void pick();
            else updateSettings({ videoDirectory: null });
          }}
        />
      </SettingItem>
      {label ? (
        <BouncyButton
          onPress={() => void pick()}
          accessibilityRole="button"
          accessibilityLabel={`更换目录，现在是 ${label}`}
        >
          <SettingItem label="目录" icon="folder" colorScheme={colorScheme}>
            <View style={styles.current}>
              <Text
                type="secondary"
                numberOfLines={1}
                ellipsizeMode="head"
                style={styles.path}
              >
                {label}
              </Text>
              <Icon
                name="chevron-right"
                size={iconSize.compact}
                color={chevronColor}
              />
            </View>
          </SettingItem>
        </BouncyButton>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  current: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginLeft: 16,
  },
  path: { flexShrink: 1, fontSize: 14 },
});
