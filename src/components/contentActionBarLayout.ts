export const CONTENT_ACTION_BAR_HEIGHT = 52;

/** Preserve safe-area clearance, then raise the floating bar by 20. */
export function getContentActionBarBottom(
  bottomInset: number,
  bottomOffset = 0,
): number {
  return Math.max(bottomInset + bottomOffset, 12) + 12;
}
