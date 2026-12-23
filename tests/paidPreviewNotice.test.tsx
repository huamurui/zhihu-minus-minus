import { render } from '@testing-library/react-native';
import { PaidPreviewNotice } from '../src/components/PaidPreviewNotice';
import { createAnswerPreviewEntry } from '../src/utils/answerPreviewEntry';
import { getPreviewFilterSignals } from '../src/utils/contentFilterSignals';

// 收藏夹列表里漏掉的那种：answer_type 没有值，也没有 paid_info。
const listed = {
  id: '1',
  type: 'answer',
  content: '<p>试读部分</p>',
  answer_type: '<UNSET>',
  comment_permission: 'paid',
};

test('从列表点进来，开头就提示付费，并且能被屏蔽规则认出', async () => {
  const entry = createAnswerPreviewEntry(listed);
  if (!entry) throw new Error('没有生成首卡');
  expect(getPreviewFilterSignals(entry).answerType).toBe('PAID');
  const view = await render(<PaidPreviewNotice item={entry} />);
  expect(view.getByText(/没买过的只能试读/)).toBeTruthy();
});

test('普通回答和已经买过的不提示', async () => {
  const free = createAnswerPreviewEntry({
    ...listed,
    answer_type: 'NORMAL',
    comment_permission: 'all',
  });
  const bought = createAnswerPreviewEntry({
    ...listed,
    paid_info: { type: 'paid_column', has_purchased: true },
  });
  if (!free || !bought) throw new Error('没有生成首卡');
  expect((await render(<PaidPreviewNotice item={free} />)).toJSON()).toBeNull();
  expect(
    (await render(<PaidPreviewNotice item={bought} />)).toJSON(),
  ).toBeNull();
});
