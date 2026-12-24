export const PULL_INDICATOR_SIZE = 24;
/** Space a floating header leaves above the resting list. */
export const FLOATING_HEADER_GAP = 10;
/** The part of the ring that is coloured while loading. */
export const PULL_ARC = 0.25;
/** How far the ring turns with the finger before letting go refreshes. */
const PULL_TURN = 270;

export interface PullIndicatorState {
  /** Coloured share of the ring, 0 to PULL_ARC. */
  arc: number;
  opacity: number;
  rotation: number;
  scale: number;
  /** From the resting top edge of the list, to sit mid-gap. */
  translateY: number;
}

/**
 * The ring for a list pulled down by `distance`. Letting go past `threshold`
 * starts the refresh with the arc and the angle it already has, so nothing
 * jumps; `spin` then keeps turning it. `held` covers all of that, from the
 * moment the finger passes the threshold: the list settles short of it, before
 * the refresh is known to have started.
 *
 * The gap a reader sees also holds what the page leaves empty at rest:
 * `gapAbove` under its header and `gapBelow` above its first row.
 */
export function getPullIndicatorState(
  distance: number,
  threshold: number,
  held: boolean,
  spin: number,
  gapAbove = 0,
  gapBelow = 0,
): PullIndicatorState {
  'worklet';
  const pulled = Math.min(1, Math.max(0, distance / threshold));
  const progress = held ? 1 : pulled;
  return {
    arc: PULL_ARC * progress,
    // Hidden until the gap is tall enough to hold the ring.
    opacity: Math.min(
      progress,
      Math.min(1, Math.max(0, distance) / PULL_INDICATOR_SIZE),
    ),
    rotation: progress * PULL_TURN + spin,
    scale: 0.8 + progress * 0.2,
    translateY:
      (Math.max(0, distance) - gapAbove + gapBelow - PULL_INDICATOR_SIZE) / 2,
  };
}
