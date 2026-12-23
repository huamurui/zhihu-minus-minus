const ZHIHU_IMAGE_URL =
  /https?:\/\/pic[a-z0-9]*\.zhimg\.com(\/[^"'\s?&<>\\]+)(\?[^"'\s<>\\]*)?/gi;
const SOURCE_ONLY_QUERY = /^\?source=[a-z0-9]+$/i;

/**
 * 知乎每次返回同一张图时，域名（picx、pica…）和 `source` 参数都可能不同。列表带来的
 * 正文先显示，详情随后到达，网址一换，图片就会重新下载、再淡入一次。路径相同就是
 * 同一张图的同一尺寸，沿用已经显示的网址。
 */
export function keepImageUrls<T extends { content?: unknown }>(
  previous: { content?: unknown } | undefined,
  next: T,
): T {
  const shown = previous?.content;
  if (typeof shown !== 'string' || typeof next.content !== 'string')
    return next;

  const shownUrls = new Map<string, string>();
  for (const [url, path, query] of shown.matchAll(ZHIHU_IMAGE_URL)) {
    if ((!query || SOURCE_ONLY_QUERY.test(query)) && !shownUrls.has(path))
      shownUrls.set(path, url);
  }
  if (shownUrls.size === 0) return next;

  const content = next.content.replace(
    ZHIHU_IMAGE_URL,
    (url: string, path: string, query?: string) =>
      !query || SOURCE_ONLY_QUERY.test(query)
        ? (shownUrls.get(path) ?? url)
        : url,
  );
  return content === next.content ? next : { ...next, content };
}
