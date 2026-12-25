import { useRef, useState } from 'react';
import { type LayoutChangeEvent, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * 首页列表底部的留白。底部栏随列表上滑收起，内容够长时滑到底已经看不见它，
 * 只需要避开系统导航栏；内容太短、底部栏收不完时才给它留出位置。
 * 按实际高度判断，不看条数：几张卡片就可能超过一屏，横屏时更少。
 */
export function useListEndPadding({
  hideDistance,
  clear,
  keepClear,
}: {
  /** 上滑多远底部栏完全收起。 */
  hideDistance: number;
  /** 底部栏还在时的留白。 */
  clear: number;
  /** 末尾有要点的按钮时一直留出位置：切换分区后底部栏会重新出现。 */
  keepClear: boolean;
}) {
  const { bottom } = useSafeAreaInsets();
  const [barLeaves, setBarLeaves] = useState(false);
  // rows 是除去底部留白的内容高度，留白变化时它不变，不会来回切换。
  const sizeRef = useRef({ viewport: 0, rows: 0 });
  const paddingBottom =
    Platform.OS === 'android' && barLeaves && !keepClear ? bottom : clear;

  const update = () => {
    const { viewport, rows } = sizeRef.current;
    setBarLeaves(viewport > 0 && rows + bottom - viewport >= hideDistance);
  };

  return {
    paddingBottom,
    onLayout: (event: LayoutChangeEvent) => {
      sizeRef.current.viewport = event.nativeEvent.layout.height;
      update();
    },
    onContentSizeChange: (_width: number, height: number) => {
      sizeRef.current.rows = height - paddingBottom;
      update();
    },
  };
}
