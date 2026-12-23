import type { ZhihuPreviewAnswerMetadata } from '@/api/zhihu/answerPreview';
import { PaidTag } from '@/components/PaidTag';
import { Text } from '@/components/Themed';

/**
 * 连续阅读页的付费提示，放在正文开头。
 * 列表不说有没有买过，所以写成对两种人都成立的一句；明确买过的不提示。
 */
export function PaidPreviewNotice({
  item,
}: {
  item: Pick<ZhihuPreviewAnswerMetadata, 'answerType'> & {
    paidPurchased?: boolean;
  };
}) {
  if (item.answerType !== 'PAID' || item.paidPurchased) return null;
  return (
    <Text type="secondary" style={{ fontSize: 13, marginBottom: 12 }}>
      <PaidTag />
      没买过的只能试读，全文要在知乎 App 里看
    </Text>
  );
}
