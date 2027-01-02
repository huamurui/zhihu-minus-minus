export const LOGIN_IN_APP_HINT =
  '请使用页面中的扫码登录：可用另一台手机的 QQ 扫码，或截图后用 QQ 扫一扫相册识别';

/**
 * Only web pages may load inside the login WebView. App handoffs such as
 * mqqapi://, wtloginmqq:// or intent:// leave the cookie jar and come back in
 * the system browser, so they must stay blocked.
 */
export function isAllowedLoginNavigation(value: string): boolean {
  if (value === 'about:blank') return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * QQ's mobile web login only offers one-key authorization through the QQ app.
 * Reloading these pages with a desktop user agent switches QQ to its
 * scan-to-login page, which completes inside the WebView cookie jar.
 */
export function isQqLoginEntry(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    if (
      url.hostname === 'www.zhihu.com' &&
      url.pathname === '/oauth/redirect/login/qqconn'
    ) {
      return true;
    }
    return (
      url.hostname === 'graph.qq.com' ||
      url.hostname === 'openmobile.qq.com' ||
      url.hostname === 'connect.qq.com' ||
      /(^|\.)ptlogin2\.qq\.com$/.test(url.hostname)
    );
  } catch {
    return false;
  }
}
