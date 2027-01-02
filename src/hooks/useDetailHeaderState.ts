import { useCallback, useLayoutEffect } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { useAnswerHeaderState } from './useAnswerHeaderState';

/** Question lists use the same reverse-scroll reveal as an answer, without an author. */
export function useDetailHeaderState(scope: string) {
  const {
    collapsed,
    headerProgress,
    scrollOffset,
    onHeaderScroll,
    activeScopeVersion,
    scopeVersion,
  } = useAnswerHeaderState(scope, scope);
  const collapseOffset = useSharedValue(Infinity);
  const maxScroll = useSharedValue(0);
  useLayoutEffect(() => {
    if (activeScopeVersion.value !== scopeVersion) return;
    collapseOffset.value = Infinity;
    maxScroll.value = 0;
  }, [collapseOffset, maxScroll, activeScopeVersion, scopeVersion]);

  const onScrollOffset = useCallback(
    (offset: number, range: number) => {
      'worklet';
      if (activeScopeVersion.value !== scopeVersion || !Number.isFinite(range))
        return;
      maxScroll.value = Math.max(0, range);
      onHeaderScroll(
        scope,
        offset,
        collapseOffset.value,
        maxScroll.value,
        true,
      );
    },
    [
      activeScopeVersion,
      scopeVersion,
      scope,
      collapseOffset,
      maxScroll,
      onHeaderScroll,
    ],
  );
  const onHeaderLayout = useCallback(
    (bottom: number) => {
      if (
        activeScopeVersion.value !== scopeVersion ||
        !Number.isFinite(bottom) ||
        bottom <= 0
      )
        return;
      collapseOffset.value = bottom;
      onHeaderScroll(scope, scrollOffset.value, bottom, maxScroll.value, false);
    },
    [
      activeScopeVersion,
      scopeVersion,
      scope,
      collapseOffset,
      maxScroll,
      onHeaderScroll,
      scrollOffset,
    ],
  );
  return {
    collapsed,
    headerProgress,
    scrollOffset,
    onScrollOffset,
    onHeaderLayout,
  };
}
