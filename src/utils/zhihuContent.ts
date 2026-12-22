import type { UploadedImage } from '@/api/zhihu/image';

const IMAGE_SOURCE = '1d2f5c51';

export function buildZhihuContent(text: string, imageHtml?: string): string {
  const trimmedText = text.trim();
  if (!imageHtml) return trimmedText;
  return trimmedText ? `${trimmedText}<br/>${imageHtml}` : imageHtml;
}

export function buildZhihuImageHtml(image: UploadedImage): string {
  const imageUrl = image.imageKey
    ? `https://pic1.zhimg.com/${image.imageKey}_qhd.png?source=${IMAGE_SOURCE}`
    : image.originalSrc || image.src;
  return `<a class="comment_img" href="${imageUrl}" data-width="${image.width}" data-height="${image.height}">[图片]</a>`;
}

/** Links embedded in comments may load images only from Zhihu's image CDN. */
export function getCommentImageUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value.startsWith('//') ? `https:${value}` : value);
    if (
      !/^https?:$/.test(parsed.protocol) ||
      !/(?:^|\.)zhimg\.com$/i.test(parsed.hostname) ||
      parsed.username ||
      parsed.password ||
      parsed.port
    )
      return null;
    parsed.protocol = 'https:';
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * 评论里给的是压缩图，例如 `v2-…_qhd.png` 最宽 480；去掉后缀就是上传时的大小。
 * 认不出的地址原样返回。
 */
export function getCommentOriginalImageUrl(url: string): string {
  return url.replace(/(\/v2-[a-f\d]{32})_[a-z\d]+(?=\.[a-z]+(?:\?|$))/i, '$1');
}
