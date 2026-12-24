import { useRouter } from 'expo-router';
import {
  NavigationContext,
  type NavigationProp,
  NavigationRouteContext,
  type ParamListBase,
} from 'expo-router/react-navigation';
import { useContext, useMemo } from 'react';
import { useOriginPane } from '@/features/adaptive-layout/PaneContext';
import { traceOpenStart } from '@/features/diagnostics/tapTrace';

/** 跳转已发出、导航还没反映出来时最多拦这么久，避免没生效的跳转一直挡着。 */
const PENDING_MS = 1000;

let lastPush: { state: unknown; target: string; at: number } | undefined;

function getRootState(navigation: NavigationProp<ParamListBase>): unknown {
  let current = navigation;
  for (let parent = current.getParent(); parent; parent = current.getParent())
    current = parent;
  return current.getState();
}

/**
 * 判断这一下点击还要不要打开新页面。新页面盖住当前页之前，第二下仍然点得到，
 * 所以看来源页是否还在最前面，而不是限制多少毫秒内不能再点。
 */
export function useCanOpenPage(): () => boolean {
  const navigation = useContext(NavigationContext);
  const twoPane = useOriginPane()?.twoPane ?? false;
  return useMemo(
    () => () => {
      // 不在任何页面里的弹层没有来源页可比。
      if (!navigation) return true;
      if (
        lastPush &&
        Date.now() - lastPush.at < PENDING_MS &&
        lastPush.state === getRootState(navigation)
      )
        return false;
      // 双栏时列表一直看得见，点别的条目要照常切换右侧。
      return twoPane || navigation.isFocused();
    },
    [navigation, twoPane],
  );
}

/** 和 `useRouter` 用法相同，连点两下只打开一个页面。 */
export function useAppRouter(): ReturnType<typeof useRouter> {
  const base = useRouter();
  const navigation = useContext(NavigationContext);
  const sourceKey = useContext(NavigationRouteContext)?.key;
  const twoPane = useOriginPane()?.twoPane ?? false;
  const canOpen = useCanOpenPage();
  return useMemo(() => {
    if (!navigation) return base;
    const push: typeof base.push = (...args) => {
      if (!canOpen()) return;
      const target = JSON.stringify([sourceKey, args[0]]);
      // 双栏里来源页可能一直看得见，只拦同一页上同一个地址的连点。
      if (
        twoPane &&
        lastPush?.target === target &&
        Date.now() - lastPush.at < PENDING_MS
      )
        return;
      lastPush = { state: getRootState(navigation), target, at: Date.now() };
      traceOpenStart();
      base.push(...args);
    };
    return { ...base, push };
  }, [base, canOpen, navigation, sourceKey, twoPane]);
}
