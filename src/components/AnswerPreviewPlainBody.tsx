import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { ZhihuPlainPreviewAnswer } from '@/api/zhihu/nextRender';
import { Text } from '@/components/Themed';
import { CollapsibleRichContent, ZhihuContent } from '@/features/rich-content';

export interface AnswerPreviewPlainBodyProps {
  item: ZhihuPlainPreviewAnswer;
  scope: string;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onRefresh: () => void;
  onSelectionActionsChange?: (visible: boolean) => void;
  footerContent?: ReactNode;
  /** Width of the text inside the card, so it needn't be measured first. */
  contentWidth?: number;
  onClippedHeightChange?: (height: number) => void;
}

/** Keep the original renderer and metadata while clipping the collapsed preview. */
export function AnswerPreviewPlainBody({
  item,
  scope,
  expanded,
  onExpandedChange,
  onRefresh,
  onSelectionActionsChange,
  footerContent,
  contentWidth,
  onClippedHeightChange,
}: AnswerPreviewPlainBodyProps) {
  const html = typeof item.content === 'string' ? item.content : undefined;
  const contentArray =
    typeof item.content === 'string' ? undefined : item.content;
  const paid = item.answerType?.toUpperCase() === 'PAID' && !item.paidPurchased;
  const incomplete = item.contentNeedTruncated || paid;

  return (
    <View>
      <CollapsibleRichContent
        key={`${scope}:${item.id}`}
        contentKey={`${scope}:${item.id}`}
        expanded={expanded}
        onExpandedChange={onExpandedChange}
        footerContent={footerContent}
        onClippedHeightChange={onClippedHeightChange}
        footer={
          incomplete ? (
            <Text type="secondary" className="text-xs mt-2">
              {paid ? '付费内容，' : ''}当前仅展示部分正文
            </Text>
          ) : undefined
        }
      >
        <View testID="answer-preview-plain-body">
          <ZhihuContent
            content={html}
            contentArray={contentArray}
            objectId={item.id}
            type="answer"
            segmentInfos={item.segmentInfos}
            linkCardInfo={item.linkCardInfo}
            selectable
            progressive
            initialContentWidth={contentWidth}
            onRefresh={onRefresh}
            onSelectionActionsChange={onSelectionActionsChange}
          />
        </View>
      </CollapsibleRichContent>
    </View>
  );
}
