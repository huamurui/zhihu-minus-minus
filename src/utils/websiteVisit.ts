import {
  getCookieValue,
  mergeCookieHeader,
  readNativeAntiCrawlCookie,
  ZHIHU_ANTI_CRAWL_COOKIE,
} from '@/api/client';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { beginNativeLoginFlow, finishNativeLoginFlow } from './authSession';

/** 读系统 Cookie 最多等这么久；读不出来也要把网页留下的 Cookie 清掉。 */
const READ_TIMEOUT_MS = 2000;

let visit = 0;

export function beginWebsiteVisit(): void {
  visit += 1;
  beginNativeLoginFlow();
}

/**
 * Ends a visit to Zhihu's website and resolves to whether it brought a new
 * anti-crawl cookie. Zhihu's content pages write that cookie, and lists such as
 * the followers fail without it. It is kept only while the website is signed in
 * to the app's account; whatever else the visit changed is dropped.
 */
export async function finishWebsiteVisit(): Promise<boolean> {
  const current = visit;
  const version = getAuthSessionVersion();
  const account = getCookieValue(useAuthStore.getState().cookies ?? '', 'z_c0');
  const antiCrawl = account
    ? await Promise.race([
        readNativeAntiCrawlCookie(account),
        new Promise<undefined>((resolve) => {
          setTimeout(resolve, READ_TIMEOUT_MS);
        }),
      ])
    : undefined;
  // The page was opened again meanwhile and has its own visit to finish.
  if (current !== visit) return false;

  const { cookies, updateActiveAccountCookies } = useAuthStore.getState();
  const renewed =
    antiCrawl !== undefined &&
    cookies !== null &&
    version === getAuthSessionVersion() &&
    getCookieValue(cookies, 'z_c0') === account &&
    getCookieValue(cookies, ZHIHU_ANTI_CRAWL_COOKIE) !== antiCrawl;
  if (renewed)
    updateActiveAccountCookies(
      mergeCookieHeader(cookies, [`${ZHIHU_ANTI_CRAWL_COOKIE}=${antiCrawl}`]),
    );
  finishNativeLoginFlow();
  return renewed;
}
