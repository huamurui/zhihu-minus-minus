import { useCallback, useInsertionEffect, useRef } from 'react';

/** 引用不变、始终调用最新一次渲染的回调，让 memo 过的子组件不因闭包更新而重渲染。 */
export function useStableCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Result {
  const latest = useRef(callback);
  useInsertionEffect(() => {
    latest.current = callback;
  });
  return useCallback((...args: Args) => latest.current(...args), []);
}
