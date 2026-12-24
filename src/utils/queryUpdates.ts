import { notifyManager } from '@tanstack/react-query';

let holds = 0;
let held: (() => void)[] = [];

notifyManager.setScheduler((notify) => {
  if (holds > 0) held.push(notify);
  else setTimeout(notify, 0);
});

/**
 * 先压住「数据到了」的通知，返回的函数用来松开。请求照常进行，数据照常进缓存，只是
 * 界面晚一点重画：页面正在滑动时重画会掉帧。松开后一次补上，只画一遍。
 */
export function holdQueryUpdates(): () => void {
  let holding = true;
  holds += 1;
  return () => {
    if (!holding) return;
    holding = false;
    holds -= 1;
    if (holds > 0 || held.length === 0) return;
    const waiting = held;
    held = [];
    setTimeout(() => {
      for (const notify of waiting) notify();
    }, 0);
  };
}
