import type { RichTextFlow } from './richText';
import { skipHidden } from './stickers';

// 字母和数字，百分号跟着数字走，免得「50%」一边有空一边没有。其他标点不算。
const WESTERN_RUN =
  /[0-9A-Za-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u024f\u0370-\u03ff\u0400-\u04ff]+[%‰]?/g;

function isCjkUnit(code: number): boolean {
  return (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    // 假名；去掉其中的标点「゠」「・」。
    (code >= 0x3041 && code <= 0x30ff && code !== 0x30a0 && code !== 0x30fb) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    code === 0x3005 ||
    code === 0x3007
  );
}

// 扩展区汉字由两个 UTF-16 单元组成，高位落在 U+20000 之后的平面。
const isCjkHighSurrogate = (code: number) => code >= 0xd840 && code <= 0xd8bf;

function endsWithCjk(text: string, end: number): boolean {
  const code = text.charCodeAt(end - 1);
  return code >= 0xdc00 && code <= 0xdfff
    ? isCjkHighSurrogate(text.charCodeAt(end - 2))
    : isCjkUnit(code);
}

function startsWithCjk(text: string, start: number): boolean {
  const code = text.charCodeAt(start);
  return isCjkUnit(code) || isCjkHighSurrogate(code);
}

type GapSource = Pick<RichTextFlow, 'text' | 'spans' | 'paragraphs'> &
  Partial<Pick<RichTextFlow, 'attachments'>>;

// 空格、换行和全角标点自己就带着空白。
const BLANK =
  /[\s\u2018-\u201d\u3001-\u301f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]/;

/** 表情图片画到了边上，和旁边的字、别的表情之间都要留空。 */
function findStickerGaps({ text, attachments = [] }: GapSource): number[] {
  const gaps = new Set<number>();
  for (const { role, start } of attachments) {
    if (role !== 'sticker') continue;
    const end = skipHidden(text, start + 1);
    if (start > 0 && !BLANK.test(text[start - 1])) gaps.add(start);
    if (end < text.length && !BLANK.test(text[end])) gaps.add(end);
  }
  return [...gaps];
}

/**
 * 中文和英文、数字的交界，以及表情图片的两侧（UTF-16 偏移，升序）。只描述显示时
 * 在哪里留空，不改原文。代码内部不留空；上下标紧跟着正文，两侧也不留。
 */
export function findTextGaps(flow: GapSource): number[] {
  const { text } = flow;
  const gaps: number[] = [];
  for (const match of text.matchAll(WESTERN_RUN)) {
    const start = match.index;
    const end = start + match[0].length;
    if (start > 0 && endsWithCjk(text, start)) gaps.push(start);
    if (end < text.length && startsWithCjk(text, end)) gaps.push(end);
  }
  const stickerGaps = findStickerGaps(flow);
  if (stickerGaps.length > 0) {
    gaps.push(...stickerGaps);
    gaps.sort((a, b) => a - b);
  }
  if (gaps.length === 0) return gaps;
  const code = [...flow.spans, ...flow.paragraphs].filter(
    (range) => range.kind === 'code',
  );
  const scripts = flow.spans.filter(
    (span) => span.kind === 'subscript' || span.kind === 'superscript',
  );
  if (code.length === 0 && scripts.length === 0) return gaps;
  return gaps.filter(
    (gap) =>
      // 前后两个字都在代码里就算代码内部；划线可能把一段代码切成相邻的两段。
      !(
        code.some((range) => range.start < gap && gap <= range.end) &&
        code.some((range) => range.start <= gap && gap < range.end)
      ) && !scripts.some((range) => range.start <= gap && gap <= range.end),
  );
}

/**
 * 给普通文字控件用：在同样的位置插入窄空格，看起来和正文一致。正文由原生端
 * 按 `findTextGaps` 留空，不走这里。结果只用于显示，不要拿去复制或比较。
 */
export function withTextGaps(text: string): string {
  let result = '';
  let cursor = 0;
  for (const gap of findTextGaps({ text, spans: [], paragraphs: [] })) {
    result += `${text.slice(cursor, gap)}\u200a`;
    cursor = gap;
  }
  return result + text.slice(cursor);
}
