import type { ZhihuContentSegment } from '@/types/zhihu';
import { getCommentImageUrl } from '@/utils/zhihuContent';

interface CoverImageSource {
  thumbnail?: string;
  thumbnail_info?: { thumbnails?: readonly unknown[] };
  content_img?: readonly string[];
  content?: string | readonly ZhihuContentSegment[];
}

/** 比这还窄的多半是表情或小图标，放大当配图会糊。 */
const MIN_IMAGE_WIDTH = 100;

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return (match?.[1] ?? match?.[2])?.replaceAll('&amp;', '&');
}

/** 正文里第一张像样的图：跳过公式、表情和懒加载的占位图。 */
function getFirstContentImage(html: string): string | null {
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    if (/\b(?:ee_img|equation|sticker|emoji)/i.test(tag)) continue;
    const width = Number(attribute(tag, 'data-rawwidth'));
    if (width > 0 && width < MIN_IMAGE_WIDTH) continue;
    for (const name of ['src', 'data-actualsrc', 'data-original']) {
      const url = getCommentImageUrl(attribute(tag, name));
      if (url) return url;
    }
  }
  return null;
}

/**
 * 卡片右侧的配图。首页的接口直接给缩略图；问题页和收藏夹常常只给正文，这时取
 * 正文里的第一张图。
 */
export function getCoverImage(source: CoverImageSource): string | null {
  if (source.thumbnail) return source.thumbnail;
  const listed = source.thumbnail_info?.thumbnails?.[0];
  if (typeof listed === 'string' && listed) return listed;
  if (listed && typeof listed === 'object' && 'url' in listed) {
    if (typeof listed.url === 'string' && listed.url) return listed.url;
  }
  if (source.content_img?.[0]) return source.content_img[0];
  if (typeof source.content === 'string')
    return getFirstContentImage(source.content);
  return (
    source.content?.find((segment) => segment.type === 'image')?.url || null
  );
}

/** 配图已经显示时，摘要里的「[图片]」就多余了；去掉后没有文字则保留原样。 */
export function stripImageLabels(excerpt: string): string {
  return excerpt.replace(/\s*\[图片\]\s*/g, ' ').trim() || excerpt;
}
