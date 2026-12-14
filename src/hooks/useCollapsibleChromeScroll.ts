import {
  runOnJS,
  type SharedValue,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';

export interface CollapsibleChromeScrollOptions {
  enabled: boolean;
  topOffset: SharedValue<number>;
  bottomOffset: SharedValue<number>;
  topHideDistance: number;
  bottomHideDistance: number;
  onScrolledChange?: (scrolled: boolean) => void;
  scrolledShowThreshold?: number;
  scrolledHideThreshold?: number;
  /** 滚动方向确认反转时回调；用于让系统底栏在往回滚时展开。 */
  onScrollDirectionChange?: (direction: 'up' | 'down') => void;
}

// 反向滚动超过这段距离才算方向反转，避免手指抖动来回触发
const DIRECTION_CHANGE_DISTANCE = 24;

export function useCollapsibleChromeScroll({
  enabled,
  topOffset,
  bottomOffset,
  topHideDistance,
  bottomHideDistance,
  onScrolledChange,
  scrolledShowThreshold = 300,
  scrolledHideThreshold = 200,
  onScrollDirectionChange,
}: CollapsibleChromeScrollOptions) {
  const lastScrollY = useSharedValue(-1);
  const isScrolled = useSharedValue(false);
  const directionAnchorY = useSharedValue(0);
  const scrollingUp = useSharedValue(false);

  return useAnimatedScrollHandler(
    {
      onScroll: (event) => {
        const currentY = event.contentOffset.y;

        if (!isScrolled.value && currentY > scrolledShowThreshold) {
          isScrolled.value = true;
          if (onScrolledChange) {
            runOnJS(onScrolledChange)(true);
          }
        } else if (isScrolled.value && currentY < scrolledHideThreshold) {
          isScrolled.value = false;
          if (onScrolledChange) {
            runOnJS(onScrolledChange)(false);
          }
        }

        if (onScrollDirectionChange) {
          if (scrollingUp.value) {
            // 记录往回滚到的最浅位置，再往下超过阈值才算重新向下
            directionAnchorY.value = Math.min(directionAnchorY.value, currentY);
            if (currentY - directionAnchorY.value > DIRECTION_CHANGE_DISTANCE) {
              scrollingUp.value = false;
              directionAnchorY.value = currentY;
              runOnJS(onScrollDirectionChange)('down');
            }
          } else {
            directionAnchorY.value = Math.max(directionAnchorY.value, currentY);
            if (
              currentY > 0 &&
              directionAnchorY.value - currentY > DIRECTION_CHANGE_DISTANCE
            ) {
              scrollingUp.value = true;
              directionAnchorY.value = currentY;
              runOnJS(onScrollDirectionChange)('up');
            }
          }
        }

        if (!enabled) {
          lastScrollY.value = currentY;
          return;
        }

        if (currentY <= 0) {
          topOffset.value = 0;
          bottomOffset.value = 0;
          lastScrollY.value = currentY;
          return;
        }

        if (lastScrollY.value >= 0) {
          const delta = currentY - lastScrollY.value;
          topOffset.value = Math.min(
            topHideDistance,
            Math.max(0, topOffset.value + delta),
          );
          bottomOffset.value = Math.min(
            bottomHideDistance,
            Math.max(0, bottomOffset.value + delta),
          );
        }

        // 始终以最新位置为下一帧的基准。导航完全离场后继续滚动不会累积
        // 额外距离，反向滚动的第一帧就会开始把它带回来。
        lastScrollY.value = currentY;
      },
    },
    [
      bottomHideDistance,
      bottomOffset,
      enabled,
      onScrollDirectionChange,
      onScrolledChange,
      scrolledHideThreshold,
      scrolledShowThreshold,
      topHideDistance,
      topOffset,
    ],
  );
}
