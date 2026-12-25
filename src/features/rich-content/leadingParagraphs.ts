import type { RichTextFlow } from './richText';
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
    text: flow.text.slice(paragraph.start, paragraph.end).replace(/\n$/, ''),
    marginTop: paragraph.marginTop ?? 0,
    marginBottom: paragraph.marginBottom ?? 0,
    ...(paragraph.emptyLine && { blankHeight: paragraph.lineHeight }),
  }));
}
