import type { LargeScreenLayoutMode } from '@/store/useSettingsStore';

export type PaneRole = 'list' | 'detail' | 'full';

export interface PaneRoute {
  key: string;
  name: string;
}

export const PANE_DIVIDER_WIDTH = 16;
const TWO_PANE_MIN_WIDTH = 840;

const LIST_TARGET = 300;
const DETAIL_TARGET = 420;
type SideInsets = { left: number; right: number };

export function shouldUseTwoPanes(
  mode: LargeScreenLayoutMode,
  width: number,
  insets?: SideInsets | null,
) {
  const available = width - (insets?.left ?? 0) - (insets?.right ?? 0);
  return (
    mode === 'dual' ||
    (mode === 'auto' &&
      width >= TWO_PANE_MIN_WIDTH &&
      available >= LIST_TARGET + DETAIL_TARGET + PANE_DIVIDER_WIDTH)
  );
}

/** Unknown routes stay full screen, especially login, editors and media viewers. */
export function getPaneRole(name: string): PaneRole {
  // Keep settings and the layout switch reachable at any pane width.
  if (name.startsWith('settings/')) return 'full';
  if (
    name === '(tabs)' ||
    name === 'search' ||
    name === 'history' ||
    name === 'question/[id]/index' ||
    name === 'user/[id]/index' ||
    name === 'topic/[id]' ||
    name === 'column/[id]' ||
    name.startsWith('collections/') ||
    name === 'user/likes' ||
    /^user\/\[id\]\/(stream|search|following|followers|mutual)$/.test(name)
  )
    return 'list';
  if (
    name === 'answer/[id]' ||
    name === 'article/[id]' ||
    name === 'pin/[id]' ||
    name === 'guest/detail' ||
    name.startsWith('comments/')
  )
    return 'detail';
  return 'full';
}

// Ratios are preferences, not a reason to compress the other pane. On small
// forced splits, relax both minimums so the divider can still be adjusted.
export function paneRatioRange(width: number) {
  const usable = Math.max(1, width - PANE_DIVIDER_WIDTH);
  const min = Math.max(0.2, Math.min(0.4, LIST_TARGET / usable));
  const max = Math.min(
    0.6,
    Math.max(0.3, 480 / usable),
    Math.max(0.45, 1 - DETAIL_TARGET / usable),
  );
  return { min, max };
}

export function fitPaneRatio(width: number, ratio: number) {
  const { min, max } = paneRatioRange(width);
  return Math.max(min, Math.min(max, Number.isFinite(ratio) ? ratio : 1 / 3));
}

export function getListPaneWidth(width: number, ratio: number): number {
  return Math.max(0, width - PANE_DIVIDER_WIDTH) * fitPaneRatio(width, ratio);
}

export function getPaneFrames(
  width: number,
  ratio: number,
  insets: SideInsets,
  expanded: boolean,
) {
  const available = Math.max(0, width - insets.left - insets.right);
  const listWidth = getListPaneWidth(available, ratio);
  const offset = expanded ? 0 : listWidth + PANE_DIVIDER_WIDTH;
  return {
    available,
    list: { left: insets.left, width: listWidth },
    detail: {
      left: insets.left + offset,
      width: Math.max(0, available - offset),
    },
  };
}

/**
 * Project one chronological stack into two panes. Resizing never dispatches a
 * navigation action: route keys, params, mounted pages and back order survive.
 * A full-screen route is a boundary; unrelated earlier pages cannot leak through.
 */
export function getVisiblePanes(
  routes: readonly PaneRoute[],
  index: number,
  enabled: boolean,
) {
  const current = routes[index];
  if (!current)
    return { listKey: undefined, detailKey: undefined, fullKey: undefined };
  if (!enabled || getPaneRole(current.name) === 'full') {
    return { listKey: undefined, detailKey: undefined, fullKey: current.key };
  }
  let listKey: string | undefined;
  let detailKey: string | undefined;
  for (let i = index; i >= 0; i--) {
    const route = routes[i];
    const role = getPaneRole(route.name);
    if (role === 'full') break;
    if (role === 'list') {
      listKey = route.key;
      break;
    }
    if (role === 'detail') detailKey ??= route.key;
  }
  // A direct detail link without a list remains fully usable on its own.
  if (!listKey)
    return { listKey: undefined, detailKey: undefined, fullKey: current.key };
  return { listKey, detailKey, fullKey: undefined };
}
