import { useEvent, useEventListener } from 'expo';
import { Stack, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, type VideoPlayer, VideoView } from 'expo-video';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { usePlayback } from './usePlayback';
import { useVideoFullscreen } from './useVideoFullscreen';
import { VideoControls } from './VideoControls';
import { TIME_UPDATE_SECONDS } from './VideoScrubber';
import { VideoCover, VideoStage, VideoTopBar } from './VideoStage';

export interface PlaybackSource {
  url: string;
  format: 'mp4' | 'hls';
}

interface VideoPlaybackProps {
  sources: readonly PlaybackSource[];
  title?: string;
  /** 第一帧出来之前显示。 */
  coverUrl?: string;
  /** 标题右边的按钮，和控制条一起显示、收起。 */
  action?: ReactNode;
  onRetry: () => void;
  onBack: () => void;
}

function NativeVideo({
  source,
  title,
  coverUrl,
  action,
  onError,
  onBack,
}: {
  source: PlaybackSource;
  title?: string;
  coverUrl?: string;
  action?: ReactNode;
  onError: () => void;
  onBack: () => void;
}) {
  const focused = useIsFocused();
  const player = useVideoPlayer(
    {
      uri: source.url,
      contentType: source.format === 'hls' ? 'hls' : 'progressive',
    },
    (instance) => {
      instance.staysActiveInBackground = false;
      instance.audioMixingMode = 'doNotMix';
      if (Platform.OS !== 'ios')
        instance.timeUpdateEventInterval = TIME_UPDATE_SECONDS;
      instance.play();
    },
  );
  const { status } = useEvent(player, 'statusChange', {
    status: player.status,
  });
  useEffect(() => {
    if (status === 'error') onError();
  }, [status, onError]);

  useEffect(() => {
    if (!focused || AppState.currentState !== 'active') player.pause();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') player.pause();
    });
    return () => subscription.remove();
  }, [focused, player]);

  const [firstFrameReady, setFirstFrameReady] = useState(false);
  if (Platform.OS === 'ios') {
    return (
      <View style={styles.player}>
        <VideoTopBar inline title={title} action={action} onBack={onBack} />
        <View style={styles.player}>
          <VideoView
            testID="native-video-player"
            player={player}
            style={styles.player}
            contentFit="contain"
            nativeControls
            onFirstFrameRender={() => setFirstFrameReady(true)}
            playsInline
            fullscreenOptions={{ enable: true }}
          />
          {!firstFrameReady && coverUrl ? (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <VideoCover uri={coverUrl} />
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <CustomPlayback
      player={player}
      focused={focused}
      status={status}
      title={title}
      coverUrl={coverUrl}
      action={action}
      onBack={onBack}
    />
  );
}

function CustomPlayback({
  player,
  focused,
  status,
  title,
  coverUrl,
  action,
  onBack,
}: Pick<VideoPlaybackProps, 'title' | 'coverUrl' | 'action' | 'onBack'> & {
  player: VideoPlayer;
  focused: boolean;
  status: VideoPlayer['status'];
}) {
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width);
  const [started, setStarted] = useState(false);
  const playback = usePlayback(player);
  const [size, setSize] = useState(player.videoTrack?.size);
  useEventListener(player, 'videoTrackChange', (event) =>
    setSize(event.videoTrack?.size),
  );
  const { available, fullscreen, setFullscreen } = useVideoFullscreen(focused);
  // 竖着的视频已经占满屏幕，转成横屏反而更小；已经横过来时总要能退出。
  const canFullscreen =
    available && (fullscreen || (size ? size.width > size.height : false));

  return (
    <View
      style={styles.player}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      {/* 系统的返回手势不问页面就退回上一页，全屏时先关掉。 */}
      <Stack.Screen options={{ gestureEnabled: !fullscreen }} />
      {focused && fullscreen ? <StatusBar style="light" hidden /> : null}
      <VideoView
        testID="native-video-player"
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls={false}
        playsInline
        onFirstFrameRender={() => setStarted(true)}
      />
      {started ? null : <VideoCover uri={coverUrl} />}
      <VideoControls
        playback={playback}
        title={title}
        action={action}
        // 安卓播完后也会回到 idle。
        loading={!playback.ended && (status === 'loading' || status === 'idle')}
        fullscreen={canFullscreen ? fullscreen : undefined}
        onFullscreenChange={setFullscreen}
        onBack={() => (fullscreen ? setFullscreen(false) : onBack())}
        surfaceWidth={width}
      />
    </View>
  );
}

/** Each rendition owns its player; switching/unmounting releases its buffers. */
export function VideoPlayback({
  sources,
  title,
  coverUrl,
  action,
  onRetry,
  onBack,
}: VideoPlaybackProps) {
  const [sourceIndex, setSourceIndex] = useState(0);
  const handleError = useCallback(() => {
    setSourceIndex((current) =>
      current === sourceIndex ? current + 1 : current,
    );
  }, [sourceIndex]);
  const source = sources[sourceIndex];
  if (!source)
    return (
      <VideoStage
        title={title}
        message="视频播放失败"
        onRetry={onRetry}
        onBack={onBack}
      />
    );
  return (
    <NativeVideo
      key={sourceIndex}
      source={source}
      title={title}
      coverUrl={coverUrl}
      action={action}
      onError={handleError}
      onBack={onBack}
    />
  );
}

const styles = StyleSheet.create({
  player: { flex: 1, width: '100%', backgroundColor: '#000000' },
});
