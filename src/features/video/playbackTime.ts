/** 双击和读屏一次跳过的秒数。 */
export const SKIP_SECONDS = 10;
/** 长按画面时的临时倍速。 */
export const HOLD_RATE = 2;
export const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;

export function formatPlaybackTime(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
    : `${minutes}:${rest}`;
}

export function clampTime(seconds: number, duration: number): number {
  return Math.min(Math.max(0, seconds), Math.max(0, duration));
}
