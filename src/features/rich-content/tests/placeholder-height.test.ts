import { compileZhihuDocument } from '../compileRichText';
import { estimatePartsHeight } from '../nativePartPreparation';
import { normalizeZhihuDocument } from '../normalization/normalizeZhihuDocument';

const TEXT = { fontSize: 17, lineHeight: 25.5 };
/** 16 characters fit on a line. */
const VIEWPORT = { width: 272, height: 800, fontScale: 1 };

function estimate(html: string): number {
  const { document } = normalizeZhihuDocument(html, {
    documentId: 'placeholder',
  });
  return estimatePartsHeight(
    compileZhihuDocument(document, TEXT).parts,
    TEXT,
    VIEWPORT,
  );
}

const lines = (html: string) => estimate(html) / TEXT.lineHeight;

test('诗歌这类用换行分开的短句，每句占一行', () => {
  const poem = Array.from({ length: 10 }, (_, row) => `第${row}句`).join(
    '<br>',
  );
  expect(lines(`<p>${poem}</p>`)).toBeGreaterThanOrEqual(10);
  expect(lines(`<p>${poem}</p>`)).toBeLessThan(11.5);
});

test('很长的图只留露出来的那一截', () => {
  const image = (height: number) =>
    estimate(
      `<figure><img src="https://example.com/a.jpg" data-rawwidth="1080" data-rawheight="${height}"></figure>`,
    );
  // 正文里最多显示宽度的 1.5 倍，上下留白另算。
  expect(image(20_000)).toBeLessThan(VIEWPORT.width * 1.7);
  expect(image(20_000)).toBeGreaterThan(VIEWPORT.width * 1.4);
  expect(image(1080)).toBeGreaterThanOrEqual(VIEWPORT.width);
});

test('代码块按行数算', () => {
  const code = Array.from({ length: 30 }, (_, row) => `line ${row}`).join('\n');
  expect(lines(`<pre><code>${code}</code></pre>`)).toBeGreaterThanOrEqual(30);
});

test('引用卡片按卡片的高度算，不是一行字', () => {
  const card = (cover = '') =>
    estimate(
      `<a data-draft-type="link-card" href="https://www.zhihu.com/question/1" data-draft-cover="${cover}">标题</a>`,
    );
  // 标题、类型两行，加上卡片的内边距。
  expect(card()).toBeGreaterThan(TEXT.lineHeight * 2);
  // 封面固定高 120。
  expect(card('https://example.com/cover.jpg') - card()).toBeGreaterThanOrEqual(
    120,
  );
});

test('视频是 16:9 的封面，下面留一份间距，有标题再加一行', () => {
  const video = (title = '') =>
    estimate(
      `<a class="video-box" data-lens-id="101" title="${title}"><img src="https://example.com/a.jpg"></a>`,
    );
  const cover = (VIEWPORT.width * 9) / 16;
  expect(video()).toBeGreaterThan(cover + 10);
  expect(video()).toBeLessThan(cover + 25);
  expect(video('标题') - video()).toBeGreaterThan(15);
});

test('没有内容时不占地方', () => {
  expect(estimate('')).toBe(0);
});
