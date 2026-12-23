import { getTargetFilterMetadata } from '../src/utils/contentFilterSignals';
import { isPaidContent, isPaidPreview } from '../src/utils/paidContent';

const ENDING = '<p>该付费内容的完整版仅支持在 App 中查看</p>';

test('paid content is recognised by either field, in any case', () => {
  expect(isPaidContent({ answer_type: 'PAID' })).toBe(true);
  expect(isPaidContent({ answer_type: 'paid' })).toBe(true);
  expect(isPaidContent({ paid_info: {} })).toBe(true);
  expect(isPaidContent({ answer_type: 'NORMAL', paid_info: null })).toBe(false);
  expect(isPaidContent({ answer_type: 'paid_knowledge' })).toBe(true);
  expect(isPaidContent({ answer_type: '<UNSET>' })).toBe(false);
  // 收藏夹列表里有一类付费回答，只有评论权限能看出来
  const listed = { answer_type: '<UNSET>', comment_permission: 'paid' };
  expect(isPaidContent(listed)).toBe(true);
  expect(getTargetFilterMetadata(listed).answerType).toBe('PAID');
  expect(isPaidContent({ comment_permission: 'all' })).toBe(false);
  // 关注流给每条普通回答都附的空壳
  const shell = { type: '', content: '', has_purchased: false };
  const free = { answer_type: 'normal', paid_info: shell };
  expect(isPaidContent(free)).toBe(false);
  expect(isPaidPreview(free)).toBe(false);
  expect(getTargetFilterMetadata(free).answerType).toBe('NORMAL');
  expect(isPaidContent(undefined)).toBe(false);
});

test('only what cannot be read in full is called a preview', () => {
  const paid = { answer_type: 'PAID', content: '<p>正文</p>' };
  expect(isPaidPreview({ ...paid, content_need_truncated: true })).toBe(true);
  expect(isPaidPreview({ ...paid, paid_info: { has_purchased: false } })).toBe(
    true,
  );
  expect(isPaidPreview({ ...paid, paid_info: { has_purchased: true } })).toBe(
    false,
  );
  // 没有任何付费字段，只能靠结尾那句话
  expect(isPaidPreview({ content: `<p>开头</p>${ENDING}` })).toBe(true);
  const link = '<a class="x" href="https://example.test/">App 内查看</a>';
  expect(isPaidPreview({ content: `<p>开头</p>${ENDING}${link}` })).toBe(true);
  // 正文里引用这句话的普通回答
  expect(isPaidPreview({ content: `${ENDING}<p>这句话是什么意思？</p>` })).toBe(
    false,
  );
  // 普通长回答对游客也会截断，不是付费
  expect(
    isPaidPreview({ answer_type: 'NORMAL', content_need_truncated: true }),
  ).toBe(false);
});
