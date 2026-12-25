import { create } from 'zustand';
import { useToastStore } from './useToastStore';

interface CollectionState {
  selectorVisible: boolean;
  selectorContentId: string | number | null;
  selectorContentType: 'answer' | 'article' | null;

  collectedStatusMap: Record<string, boolean>; // id -> isCollected
  collectedCountOffsetMap: Record<string, number>; // id -> offset delta

  openSelector: (
    contentId: string | number,
    contentType: 'answer' | 'article',
  ) => void;
  closeSelector: () => void;
  setCollectedStatus: (id: string | number, status: boolean) => void;
  updateCollectedCountOffset: (id: string | number, delta: number) => void;
  resetSession: () => void;
}

const emptySession = () => ({
  selectorVisible: false,
  selectorContentId: null,
  selectorContentType: null,

  collectedStatusMap: {},
  collectedCountOffsetMap: {},
});

export const useCollectionStore = create<CollectionState>((set) => ({
  ...emptySession(),
  openSelector: (contentId, contentType) =>
    set({
      selectorVisible: true,
      selectorContentId: contentId,
      selectorContentType: contentType,
    }),
  closeSelector: () =>
    set({
      selectorVisible: false,
      selectorContentId: null,
      selectorContentType: null,
    }),
  setCollectedStatus: (id, status) =>
    set((state) => ({
      collectedStatusMap: {
        ...state.collectedStatusMap,
        [id.toString()]: status,
      },
    })),
  updateCollectedCountOffset: (id, delta) =>
    set((state) => {
      const idStr = id.toString();
      const currentOffset = state.collectedCountOffsetMap[idStr] || 0;
      return {
        collectedCountOffsetMap: {
          ...state.collectedCountOffsetMap,
          [idStr]: currentOffset + delta,
        },
      };
    }),
  resetSession: () => {
    // 带「修改」的收藏提示属于上一个账号；「已退出」这类普通提示照常显示。
    const { toast, dismiss } = useToastStore.getState();
    if (toast?.action) dismiss();
    set(emptySession());
  },
}));
