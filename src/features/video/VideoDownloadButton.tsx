import { Alert, StyleSheet, Text } from 'react-native';
import { PlayerButton } from './PlayerButton';
import { PlayerIcon } from './PlayerIcon';
import {
  useVideoDownloads,
  type VideoDownloadRequest,
} from './useVideoDownloads';
import { PLAYER_TEXT } from './VideoStage';

/** 播放页右上角：没下时是下载图标，下载中是进度，存好后短暂显示对勾。 */
export function VideoDownloadButton({
  request,
}: {
  request: VideoDownloadRequest;
}) {
  const task = useVideoDownloads((state) => state.tasks[request.key]);
  if (task?.phase === 'saved')
    return (
      <PlayerButton
        disabled
        accessibilityLabel="视频已保存"
        style={styles.button}
      >
        <PlayerIcon name="check" size={22} />
      </PlayerButton>
    );
  if (task) {
    const percent =
      task.fraction === null ? null : `${Math.floor(task.fraction * 100)}%`;
    return (
      <PlayerButton
        onPress={() =>
          Alert.alert('停止下载这个视频？', undefined, [
            { text: '继续下载', style: 'cancel' },
            {
              text: '停止',
              style: 'destructive',
              onPress: () => useVideoDownloads.getState().cancel(request.key),
            },
          ])
        }
        accessibilityLabel={`下载中${percent ? ` ${percent}` : ''}，点击可以停止`}
        style={styles.button}
      >
        <Text style={styles.progress}>{percent ?? '…'}</Text>
      </PlayerButton>
    );
  }
  return (
    <PlayerButton
      onPress={() => void useVideoDownloads.getState().start(request)}
      accessibilityLabel="下载视频"
      style={styles.button}
    >
      <PlayerIcon name="download" size={22} />
    </PlayerButton>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: 48, height: 48 },
  progress: {
    color: PLAYER_TEXT,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
