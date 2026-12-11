import { useCallback, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useSettingsStore } from '@/store/useSettingsStore';
import {
  applyContentListFilter,
  type ContentFilterSignals,
  isCollapsedGroup,
  supportsLocalFeedFilter,
} from '@/utils/feedFilter';

const EMPTY_EXPANDED_KEYS: ReadonlySet<string> = new Set();

export function useContentListFilter(source: string, listScope?: string) {
  const settings = useSettingsStore(
    useShallow((state) => ({
      enabled: state.enableLocalFeedFilter,
      scope: state.filterScope,
      mode: state.filterMode,
      showReason: state.filterShowReason,
      blockPaid: state.filterBlockPaid,
      blockAdPlatform: state.filterBlockAdPlatform,
      blockZhihuSchool: state.filterBlockZhihuSchool,
      blockWeChat: state.filterBlockWeChat,
      blockLabeled: state.filterBlockLabeled,
      blockOrgAuthor: state.filterBlockOrgAuthor,
      blockAdvertiser: state.filterBlockAdvertiser,
      blockInsertedAnswer:
        source === 'preview' && state.filterBlockInsertedAnswer,
      enableQuality: state.filterEnableQuality,
      qualityLevel: state.filterQualityLevel,
      regexPatterns: state.filterRegexPatterns,
      keepFollowing: state.filterKeepFollowing,
      keepUpvotedByFollowee: state.filterKeepUpvotedByFollowee,
    })),
  );
  const filterEnabled =
    settings.enabled && supportsLocalFeedFilter(source, settings.scope);
  const filterInsertedAnswers = filterEnabled && settings.blockInsertedAnswer;

  const [expanded, setExpanded] = useState<{
    scope: string | undefined;
    keys: ReadonlySet<string>;
  }>({ scope: listScope, keys: EMPTY_EXPANDED_KEYS });
  const expandedKeys =
    expanded.scope === listScope ? expanded.keys : EMPTY_EXPANDED_KEYS;
  const toggleCollapsed = useCallback(
    (groupKey: string) => {
      setExpanded((current) => {
        const keys = new Set(
          current.scope === listScope ? current.keys : EMPTY_EXPANDED_KEYS,
        );
        if (keys.has(groupKey)) keys.delete(groupKey);
        else keys.add(groupKey);
        return { scope: listScope, keys };
      });
    },
    [listScope],
  );
  const resetCollapsed = useCallback(() => {
    setExpanded({ scope: listScope, keys: EMPTY_EXPANDED_KEYS });
  }, [listScope]);

  const filterItems = useCallback(
    <T>(
      items: T[],
      getSignals: (item: T) => ContentFilterSignals | undefined,
      getKey: (item: T) => string,
    ) => {
      const rows = applyContentListFilter(
        items,
        source,
        { ...settings, rules: settings },
        getSignals,
        getKey,
      );
      if (expandedKeys.size === 0) return rows;
      return rows.flatMap((row) =>
        isCollapsedGroup(row) && expandedKeys.has(row.groupKey)
          ? [row, ...row.items]
          : [row],
      );
    },
    [source, settings, expandedKeys],
  );

  const collapsedRowProps = useMemo(
    () => ({ expandedKeys, toggleCollapsed, showReason: settings.showReason }),
    [expandedKeys, toggleCollapsed, settings.showReason],
  );

  return {
    filterEnabled,
    filterInsertedAnswers,
    filterItems,
    collapsedRowProps,
    resetCollapsed,
  };
}
