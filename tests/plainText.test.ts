import { htmlToPlainText, splitHighlightedText } from '../src/utils/plainText';

describe('htmlToPlainText', () => {
  test.each([undefined, null, ''])('returns empty text for %p', (value) => {
    expect(htmlToPlainText(value)).toBe('');
  });

  test.each([
    '  原样  保留\r\n空行\n\n和缩进\t',
    '  a < b && c > d  ',
    '  a<b  ',
    'C++ vector<int> 用法',
    'if a<b 那么 c>d 成立',
    'map<string, vector<int>> 和 <T>',
    '  AT&T &amp &#65 &#x41  ',
  ])('preserves plain text %p verbatim', (value) => {
    expect(htmlToPlainText(value)).toBe(value);
  });

  test('drops pasted placeholder characters, which are drawn as OBJ boxes', () => {
    expect(htmlToPlainText('上涨50%\uFFFC\uFFFC，城市')).toBe('上涨50%，城市');
    expect(htmlToPlainText('<p>上涨&#xFFFC;城市</p>')).toBe('上涨城市');
  });

  test('keeps visible paragraphs and line breaks without hidden text', () => {
    expect(
      htmlToPlainText(
        '<p>第一<em>段</em><br>换行</p><p hidden>隐藏</p><script>忽略</script><p>第二段</p>',
      ),
    ).toBe('第一段\n换行\n第二段');
  });

  test.each([
    ['A &amp; B', 'A & B'],
    ['&#65;', 'A'],
    ['&#x4E2D;', '中'],
    ['&lt;p&gt;&amp;amp;', '<p>&amp;'],
    ['末尾</p>下一段', '末尾\n下一段'],
  ])('decodes %s exactly once', (value, expected) => {
    expect(htmlToPlainText(value)).toBe(expected);
  });

  test.each([
    ['a<b，然后 A&amp;B 后面的文字', 'a<b，然后 A&B 后面的文字'],
    ['<p>用 vector<int> 就行</p>', '用 vector<int> 就行'],
    ['见<a href="https://example.com/?a=1">链接</a>', '见链接'],
    ['正文<img src="https://example.com/a.jpg" />', '正文'],
    ['摘要被截断<a href="https://exam', '摘要被截断'],
  ])(
    'keeps words in angle brackets while reading markup in %p',
    (value, expected) => {
      expect(htmlToPlainText(value).trim()).toBe(expected);
    },
  );

  test('keeps what follows an angle bracket in a search highlight', () => {
    expect(splitHighlightedText('当a<b时 <em>排序</em> 的结果')).toEqual([
      '当a<b时 ',
      '排序',
      ' 的结果',
    ]);
  });

  test.each(['<p>甲<br>乙</p><p>丙</p>', '甲\r\n乙\n\n丙'])(
    'folds line breaks in %p for excerpts',
    (value) => {
      expect(htmlToPlainText(value, { singleLine: true })).toBe('甲 乙 丙');
    },
  );
});
