// biome-ignore lint/style/noRestrictedImports: 链接从应用外面来，不在任何组件里，用不了 hook。
import { type Href, router } from 'expo-router';
import {
  isExpoInternalUrl,
  parseRichContentDevelopmentUrl,
  parseZhihuUrl,
} from '@/utils/url';

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  if (isExpoInternalUrl(path)) return path;
  if (__DEV__) {
    const developmentPath = parseRichContentDevelopmentUrl(path);
    if (developmentPath) return developmentPath;
  }

  const contentPath = parseZhihuUrl(path);
  if (initial || !contentPath || contentPath === '/') return contentPath;
  // 交回去的话，正开着同一类页面时会把那一页换掉，按返回就回不到它了。
  // 同一篇已经开着时只提到最上面，不再多开一个。
  router.push(contentPath as Href, { dangerouslySingular: true });
  return null;
}
