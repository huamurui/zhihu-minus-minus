// biome-ignore lint/style/noRestrictedImports: 核对的就是这个模块压入了哪一页。
import { router } from 'expo-router';
import { redirectSystemPath } from '../src/app/+native-intent';
import {
  getSafeExternalUrl,
  parseRichContentDevelopmentUrl,
  parseZhihuUrl,
  sanitizeNavigationUrlForLog,
} from '../src/utils/url';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

beforeEach(() => jest.clearAllMocks());

/** 应用已经开着时，链接交给路由压入新页面，不再返回地址。 */
function openedPath(path: string, initial: boolean): unknown {
  const redirected = redirectSystemPath({ path, initial });
  if (initial) return redirected;
  expect(redirected).toBeNull();
  return jest.mocked(router.push).mock.lastCall?.[0];
}

test('login navigation logs omit credentials, query and fragment', () => {
  expect(
    sanitizeNavigationUrlForLog(
      'https://user:password@www.zhihu.com/signin?ticket=synthetic#token=synthetic',
    ),
  ).toBe('https://www.zhihu.com/signin');
  expect(sanitizeNavigationUrlForLog('broken#token=synthetic')).toBe(
    '[invalid-url]',
  );
  expect(sanitizeNavigationUrlForLog('zhihu://signin#token=synthetic')).toBe(
    '[non-web-url]',
  );
});

test.each([true, false])(
  'routes links with long malformed queries on initial=%s',
  (initial) => {
    const malformedQuery = '%EA'.repeat(2048);

    for (const path of [
      'https://www.zhihu.com/question/42/answer/84',
      'zhihu://question/42/answer/84',
      '/question/42/answer/84',
    ]) {
      expect(
        openedPath(
          `${path}?unused=${malformedQuery}&broken=%G&trailing=%`,
          initial,
        ),
      ).toBe('/answer/84');
    }
  },
);

test.each([
  ['https://example.com/article?q=1', 'https://example.com/article?q=1'],
  ['http://example.com', 'http://example.com/'],
  ['javascript:alert(1)', null],
  ['file:///private/synthetic', null],
  ['intent://synthetic#Intent;end', null],
  ['https://user:password@example.com', null],
])('restricts external content links to web URLs (%s)', (input, expected) => {
  expect(getSafeExternalUrl(input)).toBe(expected);
});

test.each([
  ['https://www.zhihu.com/question/42/answer/84?source=test', '/answer/84'],
  ['https://zhuanlan.zhihu.com/p/42#paragraph', '/article/42'],
  ['zhihu://question/42', '/question/42'],
  ['zhihu--:///people/synthetic/followers', '/user/synthetic/followers'],
  ['https://www.zhihu.com.evil.example/question/42', null],
  ['https://example.com/question/42', null],
  ['javascript://question/42', null],
])('normalizes supported links (%s)', (input, expected) => {
  expect(parseZhihuUrl(input)).toBe(expected);
});

test.each([
  ['https://www.zhihu.com/video/42', '/video/42?source=lens'],
  ['https://www.zhihu.com/zvideo/84', '/video/84?source=zvideo'],
  ['zhihu://video/42', '/video/42?source=lens'],
  ['zhihu://zvideo/84', '/video/84?source=zvideo'],
  ['zhihu--:///video/84', '/video/84?source=zvideo'],
  ['/video/84', '/video/84?source=zvideo'],
  ['zhihu--:///video/42?source=lens&ignored=1', '/video/42?source=lens'],
  [
    'zhihu--:///video/84?source=zvideo&title=%E8%A7%86%E9%A2%91',
    '/video/84?source=zvideo&title=%E8%A7%86%E9%A2%91',
  ],
])('keeps Lens and zvideo identities separate (%s)', (input, expected) => {
  expect(parseZhihuUrl(input)).toBe(expected);
  expect(openedPath(input, true)).toBe(expected);
  expect(openedPath(input, false)).toBe(expected);
});

test('direct playback routes retain only safe media resources', () => {
  const media = 'https://example.invalid/video.mp4?version=synthetic';
  const path = `/video/direct?source=direct&uri=${encodeURIComponent(media)}`;
  expect(parseZhihuUrl(`zhihu--://${path}&ignored=1`)).toBe(path);
  expect(parseZhihuUrl(path)).toBe(path);
  expect(
    parseZhihuUrl(
      'zhihu--:///video/direct?source=direct&uri=file%3A%2F%2F%2Fprivate%2Fvideo.mp4',
    ),
  ).toBeNull();
  expect(
    parseZhihuUrl(
      'zhihu--:///video/direct?source=direct&uri=https%3A%2F%2Fexample.invalid%2Fpage',
    ),
  ).toBeNull();
  expect(parseZhihuUrl(`https://www.zhihu.com${path}`)).toBeNull();
});

test('only the dev parser accepts the isolated native validation route', () => {
  expect(
    parseRichContentDevelopmentUrl(
      'zhihu--:///dev/native-validation?ignored=1',
    ),
  ).toBe('/dev/native-validation');
  expect(parseZhihuUrl('zhihu--:///dev/native-validation')).toBeNull();
  expect(
    parseRichContentDevelopmentUrl('https://example.com/dev/native-validation'),
  ).toBeNull();
});

test.each([
  [
    'https://www.zhihu.com/search?q=%E5%A4%AA%E9%98%B3%E5%85%AC&search_source=Entity&hybrid_search_source=Entity',
    '太阳公',
  ],
  [
    'https://zhida.zhihu.com/search?content_id=42&content_type=Answer&match_order=1&q=C%2B%2B%20%26%20Rust&zhida_source=entity',
    'C++ & Rust',
  ],
  ['zhihu://search?q=synthetic', 'synthetic'],
])(
  'words Zhihu links to its web search open the in-app search (%s)',
  (input, query) => {
    const path = parseZhihuUrl(input);
    expect(path?.startsWith('/search?')).toBe(true);
    expect(
      new URL(path ?? '', 'https://app.invalid').searchParams.get('q'),
    ).toBe(query);
    expect(parseZhihuUrl(path)).toBe(path);
  },
);

test.each([
  'https://www.zhihu.com/search',
  'https://www.zhihu.com/search?q=%20',
  'https://zhida.zhihu.com/question/42',
  'https://example.com/search?q=synthetic',
])('other pages are not taken for a search (%s)', (input) => {
  expect(parseZhihuUrl(input)).toBeNull();
});

test('应用开着时从外面点进来的内容压在当前页上面，按返回能回到原来那页', () => {
  const path = 'https://www.zhihu.com/question/42/answer/84';
  expect(redirectSystemPath({ path, initial: false })).toBeNull();
  // 正看着的就是这一篇时不再多开一个，由 PaneStackRouter 判断。
  expect(router.push).toHaveBeenCalledWith('/answer/84', {
    dangerouslySingular: true,
  });
});

test('链接刚好指向首页或认不出来时不压新页面', () => {
  expect(
    redirectSystemPath({ path: 'https://www.zhihu.com/', initial: false }),
  ).toBe('/');
  expect(
    redirectSystemPath({ path: 'https://example.com/x', initial: false }),
  ).toBeNull();
  expect(router.push).not.toHaveBeenCalled();
});
