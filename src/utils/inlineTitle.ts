/** Latin letters, digits and punctuation in bold average well under one em. */
const NARROW = /[\u0020-\u024f]/;

/**
 * Whether a title fits in two lines, estimated from its characters so that the
 * first frame is already final. The spare em and a half covers uneven breaks.
 */
export function fitsTwoLines(
  title: string,
  width: number,
  fontSize: number,
): boolean {
  let em = 0;
  for (const character of title) em += NARROW.test(character) ? 0.6 : 1;
  return (em + 1.5) * fontSize <= width * 2;
}
