import { useNativeBackHeader } from '@/components/navigation/StackHeaderRow';
import { useIsTwoPaneLayout } from '@/features/adaptive-layout/PaneContext';

/**
 * 回答页的标题是否固定在顶栏里。双栏和原生顶栏在那里放了别的控件，标题仍放在
 * 正文开头。
 */
export function usePinnedAnswerTitle(): boolean {
  const twoPane = useIsTwoPaneLayout();
  const { enabled: nativeBack } = useNativeBackHeader();
  return !twoPane && !nativeBack;
}
