import { type RefObject, useLayoutEffect } from 'react';
import { useActiveScreen } from '@/hooks/useActiveScreen';
import { useAnswerDetailRead } from '@/hooks/useAnswerDetailRead';
import { useQuestionRead } from '@/hooks/useQuestionRead';

/*
 * 这些组件什么都不画，只是替所在的大页面监听「在不在前面」。直接在页面里监听，
 * 打开新页时下面整页都会跟着重算，正好挤在新页的挂载前面，点下去要多等一截。
 */

export function QuestionReadReport({
  questionId,
  sessionVersion,
  ready,
}: {
  questionId: string;
  sessionVersion: number;
  ready: boolean;
}) {
  useQuestionRead(questionId, sessionVersion, ready);
  return null;
}

export function AnswerReadReport({
  answerId,
  questionId,
  enabled,
  session,
}: {
  answerId: string;
  questionId: string | undefined;
  enabled: boolean;
  session: Parameters<typeof useAnswerDetailRead>[3];
}) {
  useAnswerDetailRead(answerId, questionId, enabled, session);
  return null;
}

/** 把「在不在前面」写进 `activeRef`，给只在回调里用到它的地方。 */
export function ActiveScreenTracker({
  activeRef,
}: {
  activeRef: RefObject<boolean>;
}) {
  const active = useActiveScreen();
  useLayoutEffect(() => {
    activeRef.current = active;
  }, [active, activeRef]);
  return null;
}
