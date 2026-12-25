import type { ZhihuTopicFeedItem } from '../src/types/zhihu';
import { parseTopicFeedItem } from '../src/utils/topicFeed';

const author = { id: 'synthetic-author', name: '合成作者', avatar_url: '' };

function parse(target: Record<string, unknown>) {
  return parseTopicFeedItem({ target } as unknown as ZhihuTopicFeedItem)?.item;
}

test('a pin does not use its HTML excerpt_title as the card title', () => {
  const item = parse({
    id: 1,
    type: 'pin',
    author,
    excerpt_title:
      '<p>合成想法第一段（原文 <a href="https://link.zhihu.com/?target=x">链接</a>）</p><p class="ztext-empty-paragraph"><br></p>',
    content: [{ type: 'text', content: '合成想法第一段（原文 链接）' }],
  });

  expect(item?.type).toBe('pins');
  expect(item?.title).toBe('');
  expect(item?.excerpt).toBe('合成想法第一段（原文 链接）');
});

test('a pin whose content is plain HTML shows it as the excerpt', () => {
  const item = parse({
    id: 1,
    type: 'pin',
    author,
    excerpt_title: '<p>合成想法</p>',
    content: '<p>合成想法</p>',
  });

  expect(item?.title).toBe('');
  // 标签由卡片显示时去掉。
  expect(item?.excerpt).toContain('合成想法');
});

test('answers and articles keep their own titles', () => {
  expect(
    parse({
      id: 2,
      type: 'answer',
      author,
      question: { id: 7, title: '合成问题' },
      excerpt_title: '<p>不应使用</p>',
    })?.title,
  ).toBe('合成问题');
  expect(
    parse({
      id: 3,
      type: 'article',
      author,
      title: '合成文章',
      excerpt_title: '<p>不应使用</p>',
    })?.title,
  ).toBe('合成文章');
});
