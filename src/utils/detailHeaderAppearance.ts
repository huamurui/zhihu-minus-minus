const REVEAL_DISTANCE = 48;

export function calculateDetailHeaderAppearance(
  current: number,
  previousOffset: number,
  progress: number,
  collapseOffset: number,
  maxScroll: number,
  scrolling: boolean,
): number {
  'worklet';
  // A bounce or a shorter document can move the native offset without a reversal.
  const previous = Math.min(maxScroll, previousOffset);
  let next = 0;
  if (current > collapseOffset) {
    // Leave room to reveal, stay fully interactive, then fade near the inline header.
    const distance = Math.min(
      REVEAL_DISTANCE,
      (maxScroll - collapseOffset) / 3,
    );
    const delta = scrolling ? (previous - current) / distance : 0;
    next = Math.max(
      0,
      Math.min(1, progress + delta, (current - collapseOffset) / distance),
    );
  }
  return next;
}
