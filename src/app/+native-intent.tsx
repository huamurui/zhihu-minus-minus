import {
  isExpoInternalUrl,
  parseRichContentDevelopmentUrl,
  parseZhihuUrl,
} from '@/utils/url';

export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string | null {
  if (isExpoInternalUrl(path)) return path;
  // 临时诊断：adb 打开 zhihu--://stall-log 查看卡顿记录
  if (path.includes('stall-log')) return '/stall-log';
  if (path.includes('swipe-test')) return '/swipe-test';
  if (__DEV__) {
    const developmentPath = parseRichContentDevelopmentUrl(path);
    if (developmentPath) return developmentPath;
  }

  return parseZhihuUrl(path);
}
