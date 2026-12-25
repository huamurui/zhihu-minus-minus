import assert from 'node:assert/strict';
import { parseZhihuUrl } from '../src/utils/url';
import {
  buildProfileImageGallery,
  flattenUniquePages,
  getNextPageOffset,
  getNextRecentActivityCursor,
  getProfileAvatarOriginalUrl,
  getRecentActivityReadBoundary,
  getRecentActivityTargetId,
  isOwnMemberProfile,
  isSameMember,
  normalizeUserFeedType,
} from '../src/utils/userProfile';

test('matches a member by immutable id or url token', () => {
  const member = { id: 'hash-id', url_token: 'friendly-token' };

  assert.equal(isSameMember('hash-id', member), true);
  assert.equal(isSameMember('friendly-token', member), true);
  assert.equal(isSameMember('another-user', member), false);
});

test('does not treat every loaded profile as the signed-in member', () => {
  const me = { id: 'my-hash-id', url_token: 'my-token' };
  const anotherUser = {
    id: 'another-hash-id',
    url_token: 'another-token',
  };

  assert.equal(isOwnMemberProfile('another-token', me, anotherUser), false);
  assert.equal(isOwnMemberProfile('my-token', me, me), true);
  assert.equal(
    isOwnMemberProfile(
      'my-token',
      { id: 'my-hash-id' },
      { id: 'my-hash-id', url_token: 'my-token' },
    ),
    true,
  );
});

test('normalizes profile content types without treating videos as answers', () => {
  assert.equal(normalizeUserFeedType('answer'), 'answers');
  assert.equal(normalizeUserFeedType('articles'), 'articles');
  assert.equal(normalizeUserFeedType('moments_pin'), 'pins');
  assert.equal(normalizeUserFeedType('zvideo'), 'videos');
  assert.equal(normalizeUserFeedType('videos'), 'videos');
  assert.equal(normalizeUserFeedType('unsupported'), null);
});

test('reads pagination offsets through URLSearchParams', () => {
  assert.equal(
    getNextPageOffset(
      'https://www.zhihu.com/api/v4/members/demo/answers?limit=20&offset=40',
    ),
    40,
  );
  assert.equal(
    getNextPageOffset('/api/v4/items?offset=not-a-number'),
    undefined,
  );
  assert.equal(getNextPageOffset(undefined), undefined);
});

test('joins a double page with the next page without repeating items', () => {
  // offset=80&limit=20 returned 19 of its own items plus the 20 of offset=100,
  // while paging.next still pointed at offset=100.
  const own = Array.from({ length: 19 }, (_, index) => ({ id: `a${index}` }));
  const next = Array.from({ length: 20 }, (_, index) => ({ id: `b${index}` }));
  const items = flattenUniquePages([
    { data: [...own, ...next] },
    { data: next.map((item) => ({ ...item })) },
    { data: [{ id: 'c0' }, { id: 7 }, { id: '7' }] },
  ]);

  assert.deepEqual(
    items.map((item) => item.id),
    [...own, ...next, { id: 'c0' }, { id: 7 }].map((item) => item.id),
  );
  // The first occurrence is kept.
  assert.equal(items[19], next[0]);
});

test('keeps items without an id and tolerates missing pages', () => {
  const anonymous = { title: 'no id' } as { id?: string; title: string };
  assert.deepEqual(flattenUniquePages([{ data: [anonymous, anonymous] }]), [
    anonymous,
    anonymous,
  ]);
  assert.deepEqual(flattenUniquePages([{ data: null }, {}]), []);
  assert.deepEqual(flattenUniquePages(undefined), []);
});

test('reads recent activity timestamp cursors and page numbers', () => {
  assert.deepEqual(
    getNextRecentActivityCursor(
      'https://api.zhihu.com/moments/recent/people/member-id/activities?action=down&offset=1787412683057&page_num=2',
    ),
    { offset: 1787412683057, pageNum: 2 },
  );
  assert.equal(
    getNextRecentActivityCursor(
      '/moments/recent/people/member-id/activities?offset=1787412683057',
    ),
    undefined,
  );
  assert.equal(getNextRecentActivityCursor(undefined), undefined);
});

test('recovers exact oversized pin ids from activity URLs', () => {
  assert.equal(
    getRecentActivityTargetId({
      id: 2077095966344327700,
      type: 'moments_pin',
      url: 'https://www.zhihu.com/pin/2077095966344327531?native=1',
    }),
    '2077095966344327531',
  );
  assert.equal(getRecentActivityTargetId({ id: 123, type: 'answer' }), 123);
});

test('places the read boundary using the entry-time unread snapshot', () => {
  assert.equal(getRecentActivityReadBoundary(5, 7, false), 5);
  assert.equal(getRecentActivityReadBoundary(9, 7, false), undefined);
  assert.equal(getRecentActivityReadBoundary(9, 7, true), 7);
  assert.equal(getRecentActivityReadBoundary(0, 7, true), undefined);
  assert.equal(getRecentActivityReadBoundary(Number.NaN, 7, true), undefined);
});

test('normalizes public Zhihu video links to the internal video route', () => {
  assert.equal(
    parseZhihuUrl('https://www.zhihu.com/zvideo/123456789'),
    '/video/123456789?source=zvideo',
  );
  assert.equal(
    parseZhihuUrl('https://oia.zhihu.com/zvideos/987654321'),
    '/video/987654321?source=zvideo',
  );
});

test('resolves full-size avatar URLs from templates and standard Zhihu thumbnails', () => {
  assert.equal(
    getProfileAvatarOriginalUrl(
      'https://picx.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02_l.jpg?source=1def8aca',
      'https://picx.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02.jpg?source=1def8aca',
    ),
    'https://picx.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02.jpg?source=1def8aca',
  );
  assert.equal(
    getProfileAvatarOriginalUrl(
      'https://pic1.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02_is.jpg',
      'https://pic1.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02_{size}.jpg',
    ),
    'https://pic1.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02.jpg',
  );
  assert.equal(
    getProfileAvatarOriginalUrl(
      'https://picx.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02_xl.jpg?source=1def8aca',
    ),
    'https://picx.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02.jpg?source=1def8aca',
  );
  assert.equal(
    getProfileAvatarOriginalUrl('https://example.test/avatar_l.jpg'),
    'https://example.test/avatar_l.jpg',
  );
});

test('builds profile image galleries for avatar and banner preview', () => {
  const avatar =
    'https://picx.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02_l.jpg';
  const avatarOriginal =
    'https://picx.zhimg.com/v2-c3d7d55558d1d313d4728699178a3e02.jpg';
  const cover = 'https://pic1.zhimg.com/v2-cover.jpg';

  assert.deepEqual(
    buildProfileImageGallery({
      avatarUrl: avatar,
      avatarUrlTemplate: avatarOriginal,
      coverUrl: cover,
      initialTarget: 'avatar',
    }),
    {
      imageUrls: [avatar, cover],
      originalUrls: [avatarOriginal, undefined],
      initialIndex: 0,
    },
  );

  assert.deepEqual(
    buildProfileImageGallery({
      avatarUrl: avatar,
      coverUrl: cover,
      initialTarget: 'cover',
    }),
    {
      imageUrls: [avatar, cover],
      originalUrls: [avatarOriginal, undefined],
      initialIndex: 1,
    },
  );

  assert.deepEqual(
    buildProfileImageGallery({
      coverUrl: cover,
      initialTarget: 'cover',
    }),
    {
      imageUrls: [cover],
      originalUrls: [undefined],
      initialIndex: 0,
    },
  );

  assert.equal(
    buildProfileImageGallery({
      avatarUrl: avatar,
      initialTarget: 'cover',
    }),
    null,
  );
});
