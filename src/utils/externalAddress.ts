import { extractZhihuRedirectTarget } from './url';

export interface ExternalAddress {
  /** 完整域名，去掉开头的 `www.`。 */
  site: string;
  /** 网页在网站里的位置，去掉参数；首页为空。 */
  page: string;
  /** 知乎没抓到网页标题时，会拿（截断的）网址当标题。 */
  isTitle(title: string): boolean;
}

const withoutPrefix = (address: string) =>
  address.trim().replace(/^(?:(?:https?:)?\/\/)?(?:www\.)?/i, '');

function readable(path: string): string {
  try {
    return decodeURIComponent(path).replace(/\s+/g, ' ');
  } catch {
    // 不是 UTF-8 编码的网址，解不出来就原样显示。
    return path;
  }
}

/** 把外部网址拆成人能看懂的两部分；不访问网站。不是网页地址时返回 null。 */
export function describeExternalAddress(url: string): ExternalAddress | null {
  const target = extractZhihuRedirectTarget(url);
  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(parsed.protocol) || !parsed.hostname) return null;

  const site = withoutPrefix(parsed.hostname);
  const address = withoutPrefix(target);
  return {
    site,
    page: readable(parsed.pathname.replace(/^\/+|\/+$/g, '')),
    isTitle: (title) => {
      const shown = withoutPrefix(title);
      const start = shown.replace(/(?:\.{3}|…)$/, '');
      if (!start || !address.startsWith(start)) return false;
      return start !== shown || start.length >= site.length;
    },
  };
}
