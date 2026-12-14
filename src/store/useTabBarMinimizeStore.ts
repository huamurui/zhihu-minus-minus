import { create } from 'zustand';

interface TabBarMinimizeState {
  /** 内容被往回拖时为 true：暂停系统底栏的滚动缩小，让已缩小的底栏立即展开。 */
  expandedByScrollUp: boolean;
  setExpandedByScrollUp: (value: boolean) => void;
}

export const useTabBarMinimizeStore = create<TabBarMinimizeState>((set) => ({
  expandedByScrollUp: false,
  setExpandedByScrollUp: (value) =>
    set((state) =>
      state.expandedByScrollUp === value
        ? state
        : { expandedByScrollUp: value },
    ),
}));
