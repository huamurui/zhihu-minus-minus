import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { View, type ViewStyle } from 'react-native';
import { CollapseSlideView } from '@/features/rich-content';
import type { AnswerPreviewMotion } from '@/hooks/useAnswerPreviewCollapse';
import { planDetailCollapse, planDetailExpand } from '@/utils/detailFoldPlan';
import {
  AnswerSlideSurface,
  type ListViewport,
  useAnswerSlide,
} from './answerPreviewMotion';

/** 问题描述排在所有回答前面，它展开或收起时后面每一行都跟着滑。 */
export const QUESTION_DETAIL_SLIDE = 'question-detail';

/** 展开时最多等正文这么久；再久就先展开，剩下的后面补。 */
const PREPARE_MS = 300;
/** 滑动期间不理会再次点按。 */
const SETTLE_MS = 300;

export interface QuestionDetailMetrics {
  /** 留下的几行到屏幕上哪里为止。 */
  keptBottom: number;
  clippedHeight: number;
  lineHeight: number;
}

/** 描述所在的列表能做什么；没有提供时，展开和收起直接切换。 */
export interface QuestionDetailList {
  motion: AnswerPreviewMotion;
  /** 和下一次排版在同一帧里移动列表；做不到时返回 false。 */
  shiftBy: (delta: number, shrink: number, target: number) => boolean;
  scrollTo: (offset: number) => void;
  getViewport: () => ListViewport;
  /** 标题栏下沿。 */
  viewTop: number;
}

export const QuestionDetailListContext =
  createContext<QuestionDetailList | null>(null);

/**
 * 问题描述的展开和收起。落点见 planDetailCollapse。
 *
 * 展开分两步：先在裁住的状态下把后面的正文搭好，再一次放开，滑动途中高度不会再变。
 */
export function useQuestionDetailFold(initiallyExpanded = false) {
  const list = useContext(QuestionDetailListContext);
  const currentList = useRef(list);
  currentList.current = list;
  const [phase, setPhase] = useState<'collapsed' | 'preparing' | 'expanded'>(
    initiallyExpanded ? 'expanded' : 'collapsed',
  );
  const current = useRef(phase);
  current.current = phase;
  const measure = useRef<(() => QuestionDetailMetrics | null) | null>(null);
  const settledAt = useRef(0);

  const open = useCallback(() => {
    if (current.current !== 'preparing') return;
    current.current = 'expanded';
    const target = currentList.current;
    const metrics = measure.current?.();
    setPhase('expanded');
    if (!target?.motion.animated || !metrics || metrics.clippedHeight <= 0)
      return;
    const travel = planDetailExpand({
      ...metrics,
      screenBottom: target.getViewport().height,
    });
    if (travel <= 0) return;
    settledAt.current = Date.now() + SETTLE_MS;
    target.motion.slide({
      id: QUESTION_DETAIL_SLIDE,
      index: -1,
      from: -metrics.clippedHeight,
      to: travel - metrics.clippedHeight,
    });
  }, []);

  useEffect(() => {
    if (phase !== 'preparing') return;
    const timer = setTimeout(open, PREPARE_MS);
    return () => clearTimeout(timer);
  }, [phase, open]);

  const collapse = useCallback(() => {
    current.current = 'collapsed';
    const target = currentList.current;
    const metrics = measure.current?.();
    target?.motion.stop();
    setPhase('collapsed');
    if (!target || !metrics || metrics.clippedHeight <= 0) return;
    const { offset, maxOffset, height } = target.getViewport();
    const plan = planDetailCollapse({
      ...metrics,
      viewTop: target.viewTop,
      screenBottom: height,
      offset,
      maxOffset,
    });
    if (Math.abs(plan.shift) > 1) {
      const landing = offset + plan.shift;
      if (!target.shiftBy(plan.shift, metrics.clippedHeight, landing))
        target.scrollTo(landing);
    }
    if (!target.motion.animated) return;
    settledAt.current = Date.now() + SETTLE_MS;
    // 按钮不动时，它上面的内容是直接换掉的。
    if (plan.anchor === 'tail') target.motion.veil(plan.keptBottom);
    if (plan.slide > 0)
      target.motion.slide({
        id: QUESTION_DETAIL_SLIDE,
        index: -1,
        from: plan.slide,
        to: 0,
        ...(plan.anchor === 'kept' && Math.abs(plan.shift) > 1
          ? { list: plan.shift }
          : {}),
      });
  }, []);

  const toggle = useCallback(() => {
    if (Date.now() < settledAt.current) return;
    if (current.current === 'expanded') collapse();
    else if (current.current === 'collapsed') {
      current.current = 'preparing';
      setPhase('preparing');
    }
  }, [collapse]);

  return {
    expanded: phase === 'expanded',
    toggle,
    /** 传给 QuestionDetailContent。 */
    content: {
      collapsed: phase !== 'expanded',
      preparing: phase === 'preparing',
      onPrepared: open,
      measureRef: measure,
    },
  };
}

/** 描述下面跟着一起滑的内容。 */
export function QuestionDetailTail({ children }: { children: ReactNode }) {
  return (
    <CollapseSlideView slide={useAnswerSlide(QUESTION_DETAIL_SLIDE)}>
      {children}
    </CollapseSlideView>
  );
}

/** 描述所在的卡片；滑动时底色跟着卡片末尾走。 */
export function QuestionDetailCard({
  surface,
  className,
  style,
  children,
}: {
  surface: ViewStyle;
  className?: string;
  style?: ViewStyle;
  children: ReactNode;
}) {
  const slide = useAnswerSlide(QUESTION_DETAIL_SLIDE);
  return (
    <View
      collapsable={false}
      className={className}
      style={[surface, style, slide && { backgroundColor: 'transparent' }]}
    >
      {slide ? <AnswerSlideSurface slide={slide} surface={surface} /> : null}
      {children}
    </View>
  );
}
