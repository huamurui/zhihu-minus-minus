import { useIsFocused } from 'expo-router';
import {
  NavigationContext,
  type NavigationProp,
  NavigationRouteContext,
  type ParamListBase,
} from 'expo-router/react-navigation';
import {
  type ContextType,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { type Animated, useWindowDimensions } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

export const PaneContext = createContext<{
  width: number;
  height: number;
  routeKey?: string;
  twoPane?: boolean;
  windowInsets?: EdgeInsets;
  fixedHeaderEntryProgress?: Animated.Value;
} | null>(null);

/**
 * 可见性单独一个 context：页面被盖住时只有关心可见性的组件重新渲染。和宽高放在一起时，
 * 列表里每张卡片都会跟着重画，正好和新页的挂载挤在同一次渲染里。
 * Modal contents use window dimensions but retain their originating visibility.
 */
export const PaneVisibilityContext = createContext(true);
export const ModalOriginPaneContext =
  createContext<ContextType<typeof PaneContext>>(null);

export function PaneProvider({
  pane,
  visible,
  children,
}: {
  pane: NonNullable<ContextType<typeof PaneContext>>;
  visible: boolean;
  children: ReactNode;
}) {
  const ancestorVisible = useContext(PaneVisibilityContext);
  return (
    <PaneContext.Provider value={pane}>
      <PaneVisibilityContext.Provider value={ancestorVisible && visible}>
        {children}
      </PaneVisibilityContext.Provider>
    </PaneContext.Provider>
  );
}

/** A native modal has window bounds but still belongs to its presenting route. */
export function useOriginPane() {
  const pane = useContext(PaneContext);
  const modalOrigin = useContext(ModalOriginPaneContext);
  return pane ?? modalOrigin;
}

/** Page controls use their pane's bounds, while full-screen overlays use the window. */
export function usePaneDimensions(): ReturnType<typeof useWindowDimensions> {
  const dimensions = useWindowDimensions();
  const pane = useContext(PaneContext);
  return pane
    ? { ...dimensions, width: pane.width, height: pane.height }
    : dimensions;
}

export function usePaneVisible(): boolean {
  return useContext(PaneVisibilityContext);
}

/** Screens with fixed toolbars can animate their content with the route clock. */
export function useFixedHeaderEntryProgress(): Animated.Value | undefined {
  return useContext(PaneContext)?.fixedHeaderEntryProgress;
}

/** 页面打开的动画还没播完。单独一个 context，结束时只有用到它的组件重新渲染。 */
export const PaneEnteringContext = createContext(false);

/** 打开动画期间推迟排版、预加载等重活，免得掉帧。 */
export function usePaneEntering(): boolean {
  return useContext(PaneEnteringContext);
}

export function useIsTwoPaneLayout(): boolean {
  return useContext(PaneContext)?.twoPane ?? false;
}

/** Both visible panes can be active even though the stack has one focused route. */
export function usePaneActive(): boolean {
  const focused = useIsFocused();
  const pane = useOriginPane();
  const navigation = useContext(NavigationContext);
  const route = useContext(NavigationRouteContext);
  const visible = usePaneVisible();
  const paneKey = pane?.routeKey;
  const routeKey = route?.key;
  const subscribe = useCallback(
    (listener: () => void) => {
      const subscriptions: Array<() => void> = [];
      if (paneKey && routeKey !== paneKey) {
        let current = navigation;
        while (current) {
          subscriptions.push(current.addListener('state', listener));
          if (current.getState().routes.some(({ key }) => key === paneKey))
            break;
          current = current.getParent();
        }
      }
      return () => {
        for (const unsubscribe of subscriptions) unsubscribe();
      };
    },
    [navigation, paneKey, routeKey],
  );
  const getSelected = useCallback(
    () =>
      !paneKey ||
      !routeKey ||
      !navigation ||
      isSelectedWithinPane(navigation, routeKey, paneKey),
    [navigation, paneKey, routeKey],
  );
  const selected = useSyncExternalStore(subscribe, getSelected, getSelected);
  return visible && (pane ? selected : focused);
}

/** 盖上来的新页先画好再滑 300 毫秒，第一次打开前后要 440 毫秒左右。 */
const COVERED_SETTLE_MS = 500;
/** 返回立刻开始滑，220 毫秒就到位。 */
const RETURN_SETTLE_MS = 320;

/**
 * 和 usePaneActive 一样，但等页面切换的动画放完才变。给一更新就要整页重算的大页面用：
 * 和新页的挂载挤在一起，点下去要多等一截才开始滑。
 */
export function useSettledPaneActive(): boolean {
  const active = usePaneActive();
  const [settled, setSettled] = useState(active);
  useEffect(() => {
    if (settled === active) return;
    const timer = setTimeout(
      () => setSettled(active),
      active ? RETURN_SETTLE_MS : COVERED_SETTLE_MS,
    );
    return () => clearTimeout(timer);
  }, [active, settled]);
  return settled;
}

function isSelectedWithinPane(
  navigation: NavigationProp<ParamListBase>,
  routeKey: string,
  paneKey: string,
): boolean {
  let current: NavigationProp<ParamListBase> | undefined = navigation;
  let childKey = routeKey;
  while (current) {
    // The pane replaces only its root stack's focus, never a nested tab choice.
    if (childKey === paneKey) return true;
    const state = current.getState();
    if (state.routes[state.index]?.key !== childKey) return false;
    const parent: NavigationProp<ParamListBase> | undefined =
      current.getParent();
    if (!parent) return false;
    const parentState = parent.getState();
    if (parentState.routes.some(({ key }) => key === paneKey)) return true;
    const parentRoute = parentState.routes.find(
      (candidate) => candidate.state?.key === state.key,
    );
    if (!parentRoute) return false;
    childKey = parentRoute.key;
    current = parent;
  }
  return false;
}
