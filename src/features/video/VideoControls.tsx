import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerIcon } from './PlayerIcon';
import {
  formatPlaybackTime,
  HOLD_RATE,
  PLAYBACK_RATES,
  SKIP_SECONDS,
} from './playbackTime';
import type { Playback } from './usePlayback';
import { VideoScrubber } from './VideoScrubber';
import { PLAYER_TEXT, VideoSpinner, VideoTopBar } from './VideoStage';

const AUTO_HIDE_MS = 3000;
const SKIP_HINT_MS = 700;
/** 跳转后的短暂缓冲不转圈，免得一闪而过。 */
const SPINNER_DELAY_MS = 300;

interface VideoControlsProps {
  playback: Playback;
  title?: string;
  loading: boolean;
  /** undefined 表示没有全屏可用，例如竖着的视频。 */
  fullscreen?: boolean;
  onFullscreenChange: (next: boolean) => void;
  onBack: () => void;
  surfaceWidth: number;
}

/**
 * 盖在画面上的控制条。点一下显示或收起，双击两侧退、进，双击中间暂停，
 * 长按临时加速。播放时过几秒自己收起，暂停、拖动、选倍速时一直留着。
 */
export function VideoControls({
  playback,
  title,
  loading,
  fullscreen,
  onFullscreenChange,
  onBack,
  surfaceWidth,
}: VideoControlsProps) {
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(true);
  const [choosingRate, setChoosingRate] = useState(false);
  const [skipped, setSkipped] = useState<{ total: number } | null>(null);
  const [spinning, setSpinning] = useState(false);
  const skipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opacity = useSharedValue(1);
  const {
    isPlaying,
    ended,
    scrubbing,
    holding,
    position,
    duration,
    rate,
    skip,
    togglePlay,
    beginHold,
    endHold,
  } = playback;

  const shown = visible || ended || scrubbing;
  useEffect(() => {
    opacity.value = withTiming(shown ? 1 : 0, { duration: 160 });
  }, [opacity, shown]);
  useEffect(() => {
    if (!visible || !isPlaying || scrubbing || choosingRate) return;
    const timer = setTimeout(() => setVisible(false), AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [visible, isPlaying, scrubbing, choosingRate]);
  useEffect(() => {
    if (!loading) {
      setSpinning(false);
      return;
    }
    const timer = setTimeout(() => setSpinning(true), SPINNER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [loading]);
  useEffect(
    () => () => {
      if (skipTimer.current) clearTimeout(skipTimer.current);
    },
    [],
  );

  const toggleVisible = useCallback(() => {
    setChoosingRate(false);
    setVisible((current) => !current);
  }, []);
  const doubleTapAt = useCallback(
    (x: number) => {
      const zone = x / surfaceWidth;
      if (zone > 1 / 3 && zone < 2 / 3) {
        togglePlay();
        setVisible(true);
        return;
      }
      const seconds = zone < 0.5 ? -SKIP_SECONDS : SKIP_SECONDS;
      skip(seconds);
      // 连着双击同一侧时把秒数累加起来。
      setSkipped((current) => ({
        total:
          current && Math.sign(current.total) === Math.sign(seconds)
            ? current.total + seconds
            : seconds,
      }));
      if (skipTimer.current) clearTimeout(skipTimer.current);
      skipTimer.current = setTimeout(() => setSkipped(null), SKIP_HINT_MS);
    },
    [skip, surfaceWidth, togglePlay],
  );

  const surface = useMemo(() => {
    const tap = Gesture.Tap()
      .runOnJS(true)
      .withTestId('video-tap')
      .onEnd((_event, success) => {
        if (success) toggleVisible();
      });
    const doubleTap = Gesture.Tap()
      .runOnJS(true)
      .withTestId('video-double-tap')
      .numberOfTaps(2)
      .maxDelay(240)
      .onEnd(({ x }, success) => {
        if (success) doubleTapAt(x);
      });
    const hold = Gesture.LongPress()
      .runOnJS(true)
      .withTestId('video-hold')
      .minDuration(400)
      .maxDistance(60)
      .onStart(beginHold)
      .onFinalize(endHold);
    return Gesture.Race(hold, Gesture.Exclusive(doubleTap, tap));
  }, [toggleVisible, doubleTapAt, beginHold, endHold]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const side = {
    paddingLeft: insets.left + 16,
    paddingRight: insets.right + 16,
  };

  return (
    <>
      <GestureDetector gesture={surface}>
        <View
          accessible={!shown}
          accessibilityRole="button"
          accessibilityLabel="显示播放按钮"
          onAccessibilityTap={toggleVisible}
          style={StyleSheet.absoluteFill}
        />
      </GestureDetector>

      <Animated.View
        testID="video-controls"
        pointerEvents={shown ? 'box-none' : 'none'}
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
        style={[StyleSheet.absoluteFill, fade]}
      >
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0, 0, 0, 0.55)', 'rgba(0, 0, 0, 0)']}
          style={[styles.topShade, { height: insets.top + 88 }]}
        />
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.6)']}
          style={[styles.bottomShade, { height: insets.bottom + 120 }]}
        />

        <View pointerEvents="box-none" style={styles.center}>
          {scrubbing ? (
            <Text style={styles.scrubTime}>
              <Text>{formatPlaybackTime(position)}</Text>
              <Text style={styles.scrubTotal}>
                {` / ${formatPlaybackTime(duration)}`}
              </Text>
            </Text>
          ) : spinning ? null : (
            <Pressable
              onPress={togglePlay}
              accessibilityRole="button"
              accessibilityLabel={ended ? '重播' : isPlaying ? '暂停' : '播放'}
              style={({ pressed }) => [
                styles.playButton,
                pressed && styles.pressed,
              ]}
            >
              <PlayerIcon
                name={ended ? 'replay' : isPlaying ? 'pause' : 'play'}
                size={32}
              />
            </Pressable>
          )}
        </View>

        <View
          pointerEvents="box-none"
          style={[styles.bottom, side, { paddingBottom: insets.bottom + 8 }]}
        >
          {choosingRate ? (
            <View style={styles.rates}>
              {PLAYBACK_RATES.map((option) => {
                const selected = option === rate;
                return (
                  <Pressable
                    key={option}
                    onPress={() => {
                      playback.setRate(option);
                      setChoosingRate(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${option} 倍`}
                    style={[styles.rate, selected && styles.rateSelected]}
                  >
                    <Text
                      style={[
                        styles.rateText,
                        selected && styles.rateTextSelected,
                      ]}
                    >
                      {option}x
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <View style={styles.bar}>
            <Text style={styles.time}>{formatPlaybackTime(position)}</Text>
            <VideoScrubber playback={playback} />
            <Text style={styles.time}>{formatPlaybackTime(duration)}</Text>
            <Pressable
              onPress={() => setChoosingRate((current) => !current)}
              accessibilityRole="button"
              accessibilityLabel={`播放速度，现在 ${rate} 倍`}
              accessibilityState={{ expanded: choosingRate }}
              style={styles.barButton}
            >
              <Text style={styles.barText}>
                {rate === 1 ? '倍速' : `${rate}x`}
              </Text>
            </Pressable>
            {fullscreen === undefined ? null : (
              <Pressable
                onPress={() => onFullscreenChange(!fullscreen)}
                accessibilityRole="button"
                accessibilityLabel={fullscreen ? '退出全屏' : '全屏'}
                style={styles.barButton}
              >
                <PlayerIcon
                  name={fullscreen ? 'minimize' : 'maximize'}
                  size={22}
                />
              </Pressable>
            )}
          </View>
        </View>

        <VideoTopBar title={title} onBack={onBack} />
      </Animated.View>

      {spinning && !scrubbing ? (
        <View pointerEvents="none" style={styles.center}>
          <VideoSpinner />
        </View>
      ) : null}
      {skipped ? (
        <View
          pointerEvents="none"
          style={[
            styles.skipHint,
            skipped.total < 0 ? { left: '10%' } : { right: '10%' },
          ]}
        >
          <Text style={styles.hintText}>
            {`${skipped.total > 0 ? '+' : '−'}${Math.abs(skipped.total)} 秒`}
          </Text>
        </View>
      ) : null}
      {holding ? (
        <View
          pointerEvents="none"
          style={[styles.holdHint, { top: insets.top + 60 }]}
        >
          <Text style={styles.hintText}>{`${HOLD_RATE} 倍速播放中`}</Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  topShade: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  pressed: { opacity: 0.7 },
  scrubTime: {
    color: PLAYER_TEXT,
    fontSize: 28,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  scrubTotal: { color: 'rgba(255, 255, 255, 0.6)', fontWeight: '400' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  time: {
    color: PLAYER_TEXT,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  barButton: {
    minWidth: 36,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barText: { color: PLAYER_TEXT, fontSize: 14, fontWeight: '600' },
  rates: {
    flexDirection: 'row',
    alignSelf: 'flex-end',
    padding: 4,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  rate: {
    minWidth: 52,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateSelected: { backgroundColor: '#ffffff' },
  rateText: { color: PLAYER_TEXT, fontSize: 14, fontWeight: '600' },
  rateTextSelected: { color: '#000000' },
  skipHint: {
    position: 'absolute',
    top: '50%',
    marginTop: -18,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  holdHint: {
    position: 'absolute',
    alignSelf: 'center',
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  hintText: { color: PLAYER_TEXT, fontSize: 14, fontWeight: '600' },
});
