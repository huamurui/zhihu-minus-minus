import { COMMENT_STICKERS } from '@/constants/commentStickers';

/**
 * 看不见、不占宽度的字符。用它把显示的文字补到和原文一样长，后面的位置就都不变，
 * 划线和选字照常。它不让一行在这里断开，后面的标点不会跑到行首。
 */
const HIDDEN = '\u2060';
const LABEL = /\[[^\s[\]<>]{1,32}\]/g;

export interface TextSticker {
  /** 在原文里的位置。 */
  readonly start: number;
  /** 原文里的写法，例如「[感谢]」。 */
  readonly label: string;
  readonly url: string;
}

/** 正文里的表情是用文字写的。只认识内置的那些，别的方括号原样留着。 */
export function findStickers(source: string): TextSticker[] {
  if (!source.includes('[')) return [];
  return [...source.matchAll(LABEL)]
    .filter(([label]) => Object.hasOwn(COMMENT_STICKERS, label))
    .map((match) => ({
      start: match.index,
      label: match[0],
      url: COMMENT_STICKERS[match[0]],
    }));
}

/**
 * 从别处粘贴的文字可能带着「对象占位」字符（U+FFFC），系统会把它画成写着 OBJ
 * 的方框，显示时换成看不见的。
 */
export function hidePlaceholders(source: string): string {
  return source.replaceAll('\uFFFC', HIDDEN);
}

/** 正文交给原生端的文字，和原文一样长。表情的第一个字留给图片。 */
export function drawnText(source: string): string {
  let text = hidePlaceholders(source);
  for (const { start, label } of findStickers(source))
    text = `${text.slice(0, start)}\uFFFC${HIDDEN.repeat(label.length - 1)}${text.slice(start + label.length)}`;
  return text;
}

/** 复制出来的文字：表情已经换回原文的写法，补位的字符不带出去。 */
export function withoutHidden(text: string): string {
  return text.replaceAll(HIDDEN, '');
}

/** 选中这段原文时会复制出来的文字。 */
export function copiedText(source: string): string {
  return withoutHidden(hidePlaceholders(source));
}

/** 选字的把手可能停在补位的字符中间，移到这个表情后面。 */
export function skipHidden(text: string, offset: number): number {
  let next = offset;
  while (text[next] === HIDDEN) next += 1;
  return next;
}
