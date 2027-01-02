import {
  RECOMMEND_QUEUE_DEPTH,
  recommendPageKey,
  shouldRelayRecommendations,
} from '../src/utils/parallelPaging';

const recommendUrl = (pageNumber: number, offset: number) =>
  `https://www.zhihu.com/api/v3/feed/topstory/recommend?action=down&after_id=${offset}&desktop=true&end_offset=${offset}&page_number=${pageNumber}&session_token=tok`;

test('the recommendation relay requests only the next page the server named', () => {
  // Later cursors may belong to the server's recommendation session, so they
  // are never guessed.
  expect(RECOMMEND_QUEUE_DEPTH).toBe(1);
});

test('the recommendation relay runs only when list preloading is off', () => {
  const signedIn = { tab: 'recommend', guest: false };
  expect(
    shouldRelayRecommendations({
      ...signedIn,
      relayEnabled: true,
      listPreload: false,
    }),
  ).toBe(true);
  // Preloading already requests the next page; the relay would add nothing.
  expect(
    shouldRelayRecommendations({
      ...signedIn,
      relayEnabled: true,
      listPreload: true,
    }),
  ).toBe(false);
  expect(
    shouldRelayRecommendations({
      ...signedIn,
      relayEnabled: false,
      listPreload: false,
    }),
  ).toBe(false);
  expect(
    shouldRelayRecommendations({
      tab: 'recommend',
      guest: true,
      relayEnabled: true,
      listPreload: false,
    }),
  ).toBe(false);
  expect(
    shouldRelayRecommendations({
      tab: 'following',
      guest: false,
      relayEnabled: true,
      listPreload: false,
    }),
  ).toBe(false);
});

test('a recommendation page is known by its session and cursor', () => {
  const page = recommendUrl(3, 11);
  expect(recommendPageKey(page.replace('https:', 'http:'))).toBe(
    recommendPageKey(page),
  );
  expect(recommendPageKey(recommendUrl(4, 17))).not.toBe(
    recommendPageKey(page),
  );
  expect(recommendPageKey(page.replace('tok', 'other'))).not.toBe(
    recommendPageKey(page),
  );
  expect(recommendPageKey('zhihu://local-feed')).toBe('zhihu://local-feed');
});
