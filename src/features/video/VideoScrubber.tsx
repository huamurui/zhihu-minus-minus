import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { formatPlaybackTime, SKIP_SECONDS } from './playbackTime';
import type { Playback } from './usePlayback';

/** 播放器每隔这么久报一次位置，进度条在两次之间匀速走过去。 */
export const TIME_UPDATE_SECONDS = 0.25;

/** 进度条。按下哪里就从哪里开始拖，松手才算数。 */
export function VideoScrubber({ playback }: { playback: Playback }) {
  const { position, buffered, duration, scrubbing } = playback;
  const { beginScrub, scrubTo, endScrub, skip } = playback;
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(0);
  const ratio = duration > 0 ? Math.min(1, position / duration) : 0;

  useEffect(() => {
    progress.value = scrubbing
      ? ratio
      : withTiming(ratio, {
          duration: TIME_UPDATE_SECONDS * 1000,
          easing: Easing.linear,
        });
  }, [progress, ratio, scrubbing]);

  const pan = useMemo(() => {
    const timeAt = (x: number) => (width > 0 ? (x / width) * duration : 0);
    return Gesture.Pan()
      .runOnJS(true)
      .withTestId('video-scrub')
      .enabled(width > 0 && duration > 0)
      .minDistance(0)
      .shouldCancelWhenOutside(false)
      .onStart(({ x }) => {
        beginScrub();
        scrubTo(timeAt(x));
      })
      .onUpdate(({ x }) => scrubTo(timeAt(x)))
      .onFinalize(({ x }) => endScrub(timeAt(x)));
  }, [width, duration, beginScrub, scrubTo, endScrub]);

  const playedStyle = useAnimatedStyle(() => ({
    width: progress.value * width,
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * width }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="播放进度"
        accessibilityValue={{
          text: `${formatPlaybackTime(position)}，共 ${formatPlaybackTime(duration)}`,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) =>
          skip(
            nativeEvent.actionName === 'increment'
              ? SKIP_SECONDS
              : -SKIP_SECONDS,
          )
        }
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={styles.touch}
      >
        <View style={[styles.track, scrubbing && styles.trackActive]}>
          <View
            style={[
              styles.buffered,
              {
                width: `${duration > 0 ? Math.min(100, (Math.max(0, buffered) / duration) * 100) : 0}%`,
              },
            ]}
          />
          <Animated.View style={[styles.played, playedStyle]} />
        </View>
        <Animated.View style={[styles.thumbAnchor, thumbStyle]}>
          <View style={[styles.thumb, scrubbing && styles.thumbActive]} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  touch: { flex: 1, height: 44, justifyContent: 'center' },
  track: {
    height: 3,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  trackActive: { height: 5 },
  buffered: {
    ...StyleSheet.absoluteFill,
    right: undefined,
    backgroundColor: 'rgba(255, 255, 255, 0.32)',
  },
  played: { height: '100%', backgroundColor: '#ffffff' },
  thumbAnchor: {
    position: 'absolute',
    left: 0,
    width: 0,
    alignItems: 'center',
    overflow: 'visible',
  },
  thumb: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#ffffff' },
  thumbActive: { width: 18, height: 18, borderRadius: 9 },
});
