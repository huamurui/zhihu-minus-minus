import { create } from 'zustand';

export interface ToastAction {
  label: string;
  onPress: () => void;
}

export interface AppToast {
  id: number;
  message: string;
  action?: ToastAction;
}

interface ToastState {
  /** 同一时刻只有一条，新的直接替换旧的。 */
  toast: AppToast | null;
  /** 能画提示的地方：页面一个，每个打开的弹窗一个。由最上面的那个来画。 */
  hosts: readonly object[];
  show: (message: string, durationMs: number, action?: ToastAction) => void;
  dismiss: () => void;
  addHost: (host: object) => () => void;
}

let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;

export const useToastStore = create<ToastState>((set) => ({
  toast: null,
  hosts: [],
  show: (message, durationMs, action) => {
    clearTimeout(timer);
    set({ toast: { id: nextId++, message, action } });
    timer = setTimeout(() => set({ toast: null }), durationMs);
  },
  dismiss: () => {
    clearTimeout(timer);
    set({ toast: null });
  },
  addHost: (host) => {
    set((state) => ({ hosts: [...state.hosts, host] }));
    return () =>
      set((state) => ({ hosts: state.hosts.filter((item) => item !== host) }));
  },
}));
