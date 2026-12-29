/**
 * Android 原生 Pager 的 onPageSelected 会拖到翻页动画收尾才送到 JS，连续点底部
 * 按钮时，上一次 setPage 的事件可能在下一次 setPage 之后才到，把页码改回旧页。
 * 判断一条 onPageSelected 是否反映当前真实页：
 * - setPage 发出的翻页还在途时，只认它的目标页；
 * - 没有在途翻页（手指滑动）时，选中页必须与当前滑动位置相邻。
 */
export function isPageSelectionCurrent(
  position: number,
  pendingTarget: number | null,
  scrollPosition: number,
) {
  if (pendingTarget !== null) return position === pendingTarget;
  return Math.abs(scrollPosition - position) < 1;
}

export type PagerScrollState = 'idle' | 'dragging' | 'settling';

/**
 * Android Compose Pager 在滑动被打断（滑动中途点 tab、打开详情、切后台、
 * 系统手势取消等）时，可能一直停在 settling 而不再发出 idle：原生拖动检测
 * 会把后续按下当作打断惯性滚动消费掉，页面里的卡片收不到点击，直到切页
 * 或重启才恢复（#289 问题 2）。
 *
 * 正常收尾远小于 1 秒。settling 超时仍未 idle 就判定卡住，通知调用方把
 * Pager 强制停到当前页；每个 settling 阶段只通知一次，dragging（用户还在
 * 拖）不计时，页面失焦时暂停计时、重新聚焦后再等一个超时周期。
 */
export function createPagerSettlingWatchdog({
  timeoutMs = 1000,
  onStuck,
}: {
  timeoutMs?: number;
  onStuck: () => void;
}) {
  let settling = false;
  let active = true;
  let fired = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
  const arm = () => {
    if (!settling || !active || fired || timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      if (!settling || !active || fired) return;
      fired = true;
      onStuck();
    }, timeoutMs);
  };

  return {
    handleState(state: PagerScrollState) {
      if (state === 'settling') {
        if (!settling) {
          settling = true;
          fired = false;
        }
        arm();
      } else {
        settling = false;
        fired = false;
        clearTimer();
      }
    },
    setActive(next: boolean) {
      active = next;
      if (active) arm();
      else clearTimer();
    },
    reset() {
      settling = false;
      fired = false;
      clearTimer();
    },
    dispose() {
      clearTimer();
    },
  };
}
