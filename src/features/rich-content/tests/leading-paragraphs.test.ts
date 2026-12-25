import { compileZhihuDocument } from '../compileRichText';
import { leadingParagraphs } from '../leadingParagraphs';
import { normalizeZhihuDocument } from '../normalization/normalizeZhihuDocument';

function leading(html: string) {
  const part = compileZhihuDocument(
    normalizeZhihuDocument(html, { documentId: 'question:1' }).document,
    { fontSize: 17, lineHeight: 25.5 },
  ).parts[0];
  return leadingParagraphs(part?.type === 'flow' ? part.flow : undefined).map(
    ({ text }) => text,
  );
}

test('pictures inside a line leave room instead of an OBJ box', () => {
  const [text] = leading(
    '<p>已知<img src="https://www.zhihu.com/equation?tex=x" alt="x" eeimg="1">大于零，谢谢[感谢]了</p>',
  );
  expect(text).not.toMatch(/[\uFFFC\u2060]/);
  expect(text.replaceAll('\u3000', '')).toBe('已知大于零，谢谢了');
  expect(text).not.toBe('已知大于零，谢谢了');
});
