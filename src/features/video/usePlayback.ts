import { useEvent, useEventListener } from 'expo';
import type { VideoPlayer } from 'expo-video';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { clampTime, HOLD_RATE } from './playbackTime';

/** 拖动时画面跟着跳的最短间隔，太密会让解码器来不及。 */
const SCRUB_SEEK_INTERVAL_MS = 120;
/** 跳转后，播放器还会报来几次旧位置；这段时间内离目标太远的都不算数。 */
const STALE_AFTER_SEEK_MS = 800;

/**
 * 控制条要用的播放状态和操作。位置以这里为准：拖动途中和刚跳转完，
 * 播放器报来的旧位置不会把进度条拉回去。
 */
export function usePlayback(player: VideoPlayer) {
  const { isPlaying } = useEvent(player, 'playingChange', {
    isPlaying: player.playing,
  });
  const [position, setPosition] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [duration, setDuration] = useState(0);
  const [ended, setEnded] = useState(false);
  const [rate, setRateState] = useState(1);
  const [scrubbing, setScrubbing] = useState(false);
  const [holding, setHolding] = useState(false);
  const scrub = useRef<{ resume: boolean; lastSeekAt: number } | null>(null);
  const held = useRef(false);
  const pendingSeek = useRef<{ time: number; at: number } | null>(null);

  useEventListener(player, 'sourceLoad', (event) => {
    setDuration(event.duration);
  });
  useEventListener(player, 'playToEnd', () => setEnded(true));
  useEventListener(player, 'timeUpdate', (event) => {
    setBuffered(event.bufferedPosition);
    if (scrub.current) return;
    const pending = pendingSeek.current;
    if (pending) {
      const settled = Math.abs(event.currentTime - pending.time) < 1.5;
      if (!settled && Date.now() - pending.at < STALE_AFTER_SEEK_MS) return;
      pendingSeek.current = null;
    }
    setPosition(event.currentTime);
    // 有的视频到 sourceLoad 时还不知道总长。
    if (player.duration > 0) setDuration(player.duration);
  });

  const seekTo = useCallback(
    (seconds: number) => {
      const time = clampTime(seconds, player.duration);
      pendingSeek.current = { time, at: Date.now() };
      player.currentTime = time;
      setPosition(time);
      if (time < player.duration) setEnded(false);
    },
    [player],
  );

  const skip = useCallback(
    (seconds: number) => {
      const from = pendingSeek.current?.time ?? player.currentTime;
      seekTo(from + seconds);
    },
    [player, seekTo],
  );

  const togglePlay = useCallback(() => {
    if (ended) {
      setEnded(false);
      setPosition(0);
      player.replay();
    } else if (player.playing) player.pause();
    else player.play();
  }, [ended, player]);

  const setRate = useCallback(
    (next: number) => {
      const paused = player.status === 'readyToPlay' && !player.playing;
      player.playbackRate = next;
      // iOS 的播放器一设速度就会开始播放。
      if (Platform.OS === 'ios' && paused) player.pause();
      setRateState(next);
    },
    [player],
  );

  const beginHold = useCallback(() => {
    if (!player.playing) return;
    held.current = true;
    player.playbackRate = HOLD_RATE;
    setHolding(true);
  }, [player]);
  const endHold = useCallback(() => {
    if (!held.current) return;
    held.current = false;
    player.playbackRate = rate;
    setHolding(false);
  }, [player, rate]);

  const beginScrub = useCallback(() => {
    scrub.current = { resume: player.playing, lastSeekAt: 0 };
    player.pause();
    player.scrubbingModeOptions = { scrubbingModeEnabled: true };
    setScrubbing(true);
  }, [player]);
  const scrubTo = useCallback(
    (seconds: number) => {
      const active = scrub.current;
      if (!active) return;
      const time = clampTime(seconds, player.duration);
      setPosition(time);
      const now = Date.now();
      if (now - active.lastSeekAt < SCRUB_SEEK_INTERVAL_MS) return;
      active.lastSeekAt = now;
      player.currentTime = time;
    },
    [player],
  );
  const endScrub = useCallback(
    (seconds: number) => {
      const active = scrub.current;
      if (!active) return;
      scrub.current = null;
      player.scrubbingModeOptions = { scrubbingModeEnabled: false };
      seekTo(seconds);
      setScrubbing(false);
      if (active.resume) player.play();
    },
    [player, seekTo],
  );

  return {
    isPlaying,
    position,
    buffered,
    duration,
    ended,
    rate,
    scrubbing,
    holding,
    skip,
    togglePlay,
    setRate,
    beginHold,
    endHold,
    beginScrub,
    scrubTo,
    endScrub,
  };
}

export type Playback = ReturnType<typeof usePlayback>;
