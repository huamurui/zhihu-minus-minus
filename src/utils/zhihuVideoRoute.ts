import { isPlayableVideoUrl, parseZhihuVideoReference } from './zhihuVideo';

export interface ZhihuVideoRouteInput {
  lensId?: string;
  videoId?: string;
  url?: string;
  resourceUrl?: string;
  title?: string;
  /** 封面，播放器加载时先显示它，免得黑一下。 */
  posterUrl?: string;
}

function numericId(value: string | undefined): string | undefined {
  const id = value?.trim();
  return id && /^\d+$/.test(id) ? id : undefined;
}

/** Direct resources must be media URLs, never a page or local file. */
export function getDirectZhihuVideoUrl(
  value: string | undefined,
): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim());
    return isPlayableVideoUrl(url.href) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** 封面只认知乎图片域名的 https 地址，其他一律不带。 */
export function getVideoCoverUrl(
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' &&
      /(?:^|\.)zhimg\.com$/i.test(url.hostname) &&
      !url.username &&
      !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

function videoPage(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim(), 'https://www.zhihu.com');
    const reference = parseZhihuVideoReference(url.href);
    return reference ? { id: reference.id, source: reference.kind } : undefined;
  } catch {
    return undefined;
  }
}

/** Lens identity wins over a zvideo page ID and expiring direct resources. */
export function getZhihuVideoRoute(
  input: ZhihuVideoRouteInput,
): string | undefined {
  const lensId = numericId(input.lensId);
  const page = videoPage(input.url);
  const videoId = numericId(input.videoId);
  const identity = lensId
    ? { id: lensId, source: 'lens' }
    : (page ?? (videoId ? { id: videoId, source: 'zvideo' } : undefined));
  const uri = identity
    ? undefined
    : (getDirectZhihuVideoUrl(input.resourceUrl) ??
      getDirectZhihuVideoUrl(input.url));
  if (!identity && !uri) return undefined;
  const query = new URLSearchParams({ source: identity?.source ?? 'direct' });
  if (uri) query.set('uri', uri);
  if (input.title?.trim()) query.set('title', input.title.trim().slice(0, 200));
  const cover = getVideoCoverUrl(input.posterUrl);
  if (cover) query.set('cover', cover);
  return `zhihu--:///video/${identity?.id ?? 'direct'}?${query}`;
}
