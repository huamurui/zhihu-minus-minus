interface MeasuredList {
  props: { data?: readonly unknown[] | null };
  /** FlashList hands out the layout it keeps itself, not a copy. */
  getLayout: (index: number) => { y: number; height: number } | undefined;
}

/**
 * 提前告诉列表：这一行会矮多少，后面的行跟着上移多少。
 *
 * FlashList 按已知的高度挑要画的行，要等新的一行量完才知道它变矮了。一篇很长的回答
 * 在末尾收起时，按旧高度算，新位置上只有它自己和上面几行；正看着的下面几行会被拿去
 * 画上面的，随后再重新画回来，中间就是空白和占位灰条。量完的结果一样时不会再变。
 */
export function shortenListRow(
  list: MeasuredList,
  index: number,
  by: number,
): void {
  const row = list.getLayout(index);
  if (!row || by <= 0 || by >= row.height) return;
  row.height -= by;
  const count = list.props.data?.length ?? 0;
  for (let next = index + 1; next < count; next++) {
    const layout = list.getLayout(next);
    if (layout) layout.y -= by;
  }
}
