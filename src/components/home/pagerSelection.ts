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
