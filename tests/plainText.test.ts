import { htmlToPlainText } from '../src/utils/plainText';

describe('htmlToPlainText', () => {
  test.each([undefined, null, ''])('returns empty text for %p', (value) => {
    expect(htmlToPlainText(value)).toBe('');
  });

  test.each([
    '  原样  保留\r\n空行\n\n和缩进\t',
    '  a < b && c > d  ',
    '  a<b  ',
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

  test.each(['<p>甲<br>乙</p><p>丙</p>', '甲\r\n乙\n\n丙'])(
    'folds line breaks in %p for excerpts',
    (value) => {
      expect(htmlToPlainText(value, { singleLine: true })).toBe('甲 乙 丙');
    },
  );
});
