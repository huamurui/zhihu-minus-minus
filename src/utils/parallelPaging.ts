const RECOMMEND_PATH = '/api/v3/feed/topstory/recommend';
const RECOMMEND_CURSOR_KEYS = [
  'page_number',
  'after_id',
  'end_offset',
] as const;

/**
 * With 推荐流请求接力 on, recommendation requests kept in flight ahead of the
 * list: only the next page, by the URL the previous page named. The cursor in
 * that URL may carry the server's recommendation session, so later pages are
 * never guessed or requested out of order; the server sees the same requests
 * in the same order as without the switch, only sooner.
 */
export const RECOMMEND_QUEUE_DEPTH = 1;

/**
 * Whether the signed-in recommendation feed runs the relay. Avoid buffering a second
 * copy of the next page when list preloading is already active.
 */
export function shouldRelayRecommendations(options: {
  relayEnabled: boolean;
  listPreload: boolean;
  tab: string;
  guest: boolean;
}) {
  return (
    options.relayEnabled &&
    !options.listPreload &&
    options.tab === 'recommend' &&
    !options.guest
  );
}

/**
 * Identity of a recommendation page: its session and cursor, whatever the
 * scheme (`next` arrives as http) or parameter order. Other URLs are their own
 * identity.
 */
export function recommendPageKey(url: string): string {
  try {
    const parsed = new URL(url);
    const session = parsed.searchParams.get('session_token');
    if (parsed.pathname.endsWith(RECOMMEND_PATH) && session)
      return [
        'recommend',
        session,
        ...RECOMMEND_CURSOR_KEYS.map((key) => parsed.searchParams.get(key)),
      ].join(':');
  } catch {
    // Not an absolute URL: fall back to the text itself.
  }
  return url;
}
