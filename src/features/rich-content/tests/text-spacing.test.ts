import { drawnText, findStickers } from '../stickers';
import { findTextGaps } from '../textSpacing';

type Flow = Parameters<typeof findTextGaps>[0];

function gapped(text: string, ranges: Partial<Flow> = {}): string {
  const gaps = findTextGaps({ text, spans: [], paragraphs: [], ...ranges });
  let result = '';
  let cursor = 0;
  for (const gap of gaps) {
    result += `${text.slice(cursor, gap)}|`;
    cursor = gap;
  }
  return result + text.slice(cursor);
}

function gappedStickers(source: string): string {
  const attachments = findStickers(source).map(({ start, label, url }) => ({
    id: `sticker-${start}`,
    nodeId: 'text',
    start,
    end: start + 1,
    kind: 'image' as const,
    role: 'sticker' as const,
    url,
    copyText: label,
  }));
  return gapped(drawnText(source), { attachments });
}

const range = (text: string, part: string) => ({
  start: text.indexOf(part),
  end: text.indexOf(part) + part.length,
  nodeId: part,
});

describe('findTextGaps', () => {
  it.each([
    ['接触React Native时', '接触|React Native|时'],
    ['从0.76版本开始', '从|0.76|版本开始'],
    ['2026年的iPhone', '2026|年的|iPhone'],
    ['かなとKana、カタカナー1', 'かなと|Kana、カタカナー|1'],
    ['涨了50%的人', '涨了|50%|的人'],
    ['给Привет和αβγ', '给|Привет|和|αβγ'],
  ])('留在中文和英文、数字的交界：%s', (text, expected) => {
    expect(gapped(text)).toBe(expected);
  });

  it.each([
    '已经有 space 了',
    '“React”和（Vue）',
    '++的人',
    '中文，English。中文',
    'ABC・テスト',
    '全角Ａ１字',
    '第一行\nReact',
    '图\ufffcA',
    '',
  ])('标点、空格、换行和附件旁边不加：%j', (text) => {
    expect(gapped(text)).toBe(text);
  });

  it('扩展区汉字按完整字符判断，表情不算汉字', () => {
    expect(gapped('𠮷A𠮷')).toBe('𠮷|A|𠮷');
    expect(gapped('😀A😀')).toBe('😀A😀');
  });

  it('代码内部不加，代码两侧照常加', () => {
    const text = '运行npm装依赖later再说';
    const spans = [{ ...range(text, 'npm装依赖later'), kind: 'code' as const }];
    expect(gapped(text, { spans })).toBe('运行|npm装依赖later|再说');
    const paragraphs = [
      { start: 0, end: text.length, nodeId: 'p', kind: 'code' as const },
    ];
    expect(gapped(text, { paragraphs })).toBe(text);
  });

  it('一段代码被划线切成两段时，切口处也不留空', () => {
    const text = '运行npm装依赖再说';
    const spans = [
      { ...range(text, 'npm'), kind: 'code' as const },
      { ...range(text, '装依赖'), kind: 'code' as const },
    ];
    expect(gapped(text, { spans })).toBe('运行|npm装依赖再说');
  });

  it('上下标紧跟正文', () => {
    const text = '研究表明1后来CO2排放';
    const spans = [
      { ...range(text, '1'), kind: 'superscript' as const },
      { ...range(text, '2'), kind: 'subscript' as const },
    ];
    expect(gapped(text, { spans })).toBe('研究表明1后来|CO2排放');
  });

  it.each([
    ['就为气死你[感谢]啊', '就为气死你|[感谢]|啊'],
    ['圣诞快乐[飙泪笑]', '圣诞快乐|[飙泪笑]'],
    ['Merry[感谢]2026年', 'Merry|[感谢]|2026|年'],
    ['笑死[飙泪笑][飙泪笑]', '笑死|[飙泪笑]|[飙泪笑]'],
    ['哈哈~[飙泪笑]', '哈哈~|[飙泪笑]'],
  ])('表情图片和旁边的字之间留空：%s', (text, expected) => {
    expect(gappedStickers(text)).toBe(drawnText(expected));
  });

  it.each([
    '[感谢]',
    '好的，[感谢]。',
    '“[感谢]”',
    '好的 [感谢] 啊',
    '好的\n[感谢]\n啊',
  ])('表情在开头结尾，或旁边已经有空白时不加：%j', (text) => {
    expect(gappedStickers(text)).toBe(drawnText(text));
  });
});
