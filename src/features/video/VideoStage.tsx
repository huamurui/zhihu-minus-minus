import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedLoadingIndicator } from '@/components/ThemedLoadingIndicator';
import { getCachedImageSource } from '@/utils/imageSource';
import { PlayerButton } from './PlayerButton';
import { PlayerIcon } from './PlayerIcon';

/** 播放页始终是黑底白字，不跟随主题色。 */
export const PLAYER_TEXT = '#ffffff';
export const PLAYER_TEXT_SECONDARY = 'rgba(255, 255, 255, 0.72)';

export function VideoTopBar({
  inline = false,
  title,
  action,
  onBack,
}: {
  title?: string;
  inline?: boolean;
  /** 标题右边的按钮。 */
  action?: ReactNode;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.topBar,
        inline && { position: 'relative' },
        {
          paddingTop: insets.top + 4,
          paddingLeft: insets.left + 4,
          paddingRight: insets.right + (action ? 4 : 16),
        },
      ]}
    >
      <PlayerButton
        onPress={onBack}
        accessibilityLabel="返回"
        style={styles.back}
      >
        <PlayerIcon name="back" size={24} />
      </PlayerButton>
      <Text numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      {action}
    </View>
  );
}

export function VideoCover({ uri }: { uri?: string }) {
  if (!uri) return null;
  return (
    <Image
      testID="video-cover"
      source={getCachedImageSource(uri)}
      accessible={false}
      resizeMode="contain"
      style={StyleSheet.absoluteFill}
    />
  );
}

export function VideoSpinner() {
  return (
    <ThemedLoadingIndicator
      size={40}
      color={PLAYER_TEXT}
      trackColor="rgba(255, 255, 255, 0.25)"
    />
  );
}

/** 还没开始播，或者播不了时的画面：封面、返回，加上中间的转圈或提示。 */
export function VideoStage({
  title,
  coverUrl,
  message,
  onRetry,
  onBack,
}: {
  title?: string;
  coverUrl?: string;
  /** 不传就是还在加载。 */
  message?: string;
  onRetry?: () => void;
  onBack: () => void;
}) {
  let content: ReactNode = <VideoSpinner />;
  if (message)
    content = (
      <>
        <Text style={styles.message}>{message}</Text>
        {onRetry ? (
          <PlayerButton onPress={onRetry} style={styles.retry}>
            <Text style={styles.retryText}>重新加载</Text>
          </PlayerButton>
        ) : null}
      </>
    );
  return (
    <View style={styles.stage}>
      {message ? null : <VideoCover uri={coverUrl} />}
      <View style={styles.center}>{content}</View>
      <VideoTopBar title={title} onBack={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: '#000000' },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, color: PLAYER_TEXT, fontSize: 16, fontWeight: '600' },
  message: { color: PLAYER_TEXT_SECONDARY, fontSize: 15 },
  retry: {
    marginTop: 16,
    minHeight: 40,
    paddingHorizontal: 24,
    borderRadius: 20,
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  retryText: { color: PLAYER_TEXT, fontSize: 15, fontWeight: '600' },
});
