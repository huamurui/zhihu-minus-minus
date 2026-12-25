import {
  getProfileCoverState,
  getProfileEmptyHeight,
  getProfileEmptyShift,
  getProfileHeaderOffset,
  getProfileMinContentHeight,
  getProfileResizedOffset,
  getProfileSyncedOffset,
  PROFILE_COVER_SCROLL_DISTANCE,
} from '../src/utils/profileScroll';

describe('profile cover collapse', () => {
  test('keeps cover movement within its reserved space and ignores invalid offsets', () => {
    for (const offset of [0, 56, 900]) {
      const { translateY } = getProfileCoverState(offset);
      expect(translateY).toBeLessThanOrEqual(0);
      expect(translateY).toBeGreaterThanOrEqual(-PROFILE_COVER_SCROLL_DISTANCE);
    }
    for (const offset of [-80, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(getProfileCoverState(offset).translateY).toBe(0);
    }
  });
});

describe('profile tab scroll coordination', () => {
  test('re-expands a previously scrolled tab to the current visible header', () => {
    expect(getProfileSyncedOffset(0, 900, 320)).toBe(0);
    expect(getProfileSyncedOffset(120, 900, 320)).toBe(120);
    expect(getProfileSyncedOffset(120, 20, 320)).toBe(120);
  });

  test('preserves independent reading positions while the header is collapsed', () => {
    expect(getProfileSyncedOffset(800, 650, 320)).toBe(650);
    expect(getProfileSyncedOffset(320, 0, 320)).toBe(320);
    expect(getProfileSyncedOffset(800, 120, 320)).toBe(320);
  });

  test('does not copy pull-to-refresh overscroll into another tab', () => {
    expect(getProfileSyncedOffset(-80, 600, 320)).toBe(0);
    expect(getProfileHeaderOffset([-80, 160], 0, 320)).toBe(0);
    expect(getProfileHeaderOffset([-80, 160], 0.5, 320)).toBe(80);
  });

  test('interpolates clamped headers instead of deep list reading positions', () => {
    expect(getProfileHeaderOffset([900, 0], 0.5, 320)).toBe(160);
    expect(getProfileHeaderOffset([900, 0], 0.75, 320)).toBe(80);
    expect(getProfileHeaderOffset([900, 700], 0.5, 320)).toBe(320);
    expect(getProfileHeaderOffset([0, 160, 320], 1.5, 320)).toBe(240);
  });

  test('keeps horizontal overscroll within the first and final headers', () => {
    expect(getProfileHeaderOffset([80, 240], -0.2, 320)).toBe(80);
    expect(getProfileHeaderOffset([80, 240], 1.2, 320)).toBe(240);
    expect(getProfileHeaderOffset([], 0, 320)).toBe(0);
  });

  test('gives empty portrait and landscape pages the full collapse range', () => {
    expect(getProfileMinContentHeight(720, 320) - 720).toBe(320);
    expect(getProfileMinContentHeight(300, 180) - 300).toBe(180);
    expect(getProfileMinContentHeight(720, 0)).toBe(720);
  });

  test('resizes partially expanded headers while preserving the expansion ratio', () => {
    expect(getProfileResizedOffset(0, 320, 480)).toBe(0);
    expect(getProfileResizedOffset(160, 320, 480)).toBe(240);
    expect(getProfileResizedOffset(240, 480, 320)).toBe(160);
  });

  test('keeps the same content position after a collapsed header resizes', () => {
    expect(getProfileResizedOffset(320, 320, 480)).toBe(480);
    expect(getProfileResizedOffset(820, 320, 480)).toBe(980);
    expect(getProfileResizedOffset(820, 320, 180)).toBe(680);
  });

  test('handles the initial unmeasured header and removal of collapse space', () => {
    expect(getProfileResizedOffset(0, 0, 320)).toBe(0);
    expect(getProfileResizedOffset(50, 0, 320)).toBe(370);
    expect(getProfileResizedOffset(160, 320, 0)).toBe(0);
    expect(getProfileResizedOffset(500, 320, 0)).toBe(180);
    expect(getProfileSyncedOffset(0, 500, 0)).toBe(500);
  });

  test('does not feed invalid measurements into native scrolling or transforms', () => {
    expect(getProfileSyncedOffset(Number.NaN, 900, 320)).toBe(0);
    expect(getProfileHeaderOffset([Number.NaN], Number.NaN, 320)).toBe(0);
    expect(getProfileHeaderOffset([80], 0, -1)).toBe(0);
    expect(getProfileMinContentHeight(Number.NaN, -1)).toBe(0);
    expect(getProfileResizedOffset(-80, 320, 480)).toBe(0);
  });
});

describe('empty and loading states', () => {
  // 视口 800，头部 360（收起 280 后剩 80），底部留 24
  const height = getProfileEmptyHeight(800, 360, 24);
  /** 空状态中心在屏幕上的位置。 */
  const centerOnScreen = (offset: number) =>
    360 + height / 2 + getProfileEmptyShift(offset, 280) - offset;

  test('stay centered in the visible area at any header position', () => {
    expect(centerOnScreen(0)).toBe((360 + 776) / 2);
    expect(centerOnScreen(140)).toBe((220 + 776) / 2);
    expect(centerOnScreen(280)).toBe((80 + 776) / 2);
  });

  test('do not move further once the header is collapsed', () => {
    expect(getProfileEmptyShift(900, 280)).toBe(140);
    expect(getProfileEmptyShift(-60, 280)).toBe(0);
  });

  test('keep room for the message under a header taller than the screen', () => {
    expect(getProfileEmptyHeight(400, 380, 24)).toBe(200);
  });

  test('come into the middle once a header taller than the screen collapses', () => {
    // 视口 760，展开长简介后头部 1340，收起 1204 后剩 136
    const area = getProfileEmptyHeight(760, 1340, 24);
    const center = (offset: number) =>
      1340 +
      area / 2 +
      getProfileEmptyShift(offset, 1204, area - (760 - 1340 - 24)) -
      offset;
    expect(center(1204)).toBe((136 + 736) / 2);
    // 还没滑到时留在头部下面，不会移到头部底下
    expect(center(0)).toBe(1340 + area / 2);
  });
});
