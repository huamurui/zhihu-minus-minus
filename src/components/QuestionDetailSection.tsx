import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { QuestionDetailContent } from './QuestionDetailContent';
import {
  QuestionDetailTail,
  useQuestionDetailFold,
} from './questionDetailFold';

/** 问题描述和它的展开、收起按钮。短到不用收起时只有正文。 */
export function QuestionDetailSection({
  content,
  questionId,
  summary,
  foldable,
  initiallyExpanded,
  renderToggle,
}: {
  content: string;
  questionId: string;
  summary: string;
  foldable: boolean;
  initiallyExpanded?: boolean;
  renderToggle: (expanded: boolean, toggle: () => void) => ReactNode;
}) {
  const fold = useQuestionDetailFold(initiallyExpanded);
  return (
    <>
      <Pressable
        // 点前几行也能展开；展开后让给正文自己的链接和选字。
        accessible={false}
        disabled={!foldable || fold.expanded}
        onPress={fold.toggle}
      >
        <QuestionDetailContent
          content={content}
          questionId={questionId}
          summary={summary}
          {...fold.content}
          collapsed={foldable && fold.content.collapsed}
        />
      </Pressable>
      {foldable ? (
        <QuestionDetailTail>
          {renderToggle(fold.expanded, fold.toggle)}
        </QuestionDetailTail>
      ) : null}
    </>
  );
}
