import type { RichTextFlow } from './richText';
import { withoutHidden } from './stickers';
import type { RichContentLeadingParagraph } from './types';

/** Enough for a preview; a placeholder never lays out a whole long body. */
const MAX_PARAGRAPHS = 5;

const NONE: readonly RichContentLeadingParagraph[] = [];

/** The paragraphs a body opens with; none when it does not start with text. */
export function leadingParagraphs(
  flow: RichTextFlow | undefined,
): readonly RichContentLeadingParagraph[] {
  if (!flow) return NONE;
  return flow.paragraphs.slice(0, MAX_PARAGRAPHS).map((paragraph) => ({
    // 行内的公式和表情先空一个字的位置；占位字符直接画出来是写着 OBJ 的方框。
    text: withoutHidden(
      flow.text.slice(paragraph.start, paragraph.end).replace(/\n$/, ''),
    ).replaceAll('\uFFFC', '\u3000'),
    marginTop: paragraph.marginTop ?? 0,
    marginBottom: paragraph.marginBottom ?? 0,
    ...(paragraph.emptyLine && { blankHeight: paragraph.lineHeight }),
  }));
}
