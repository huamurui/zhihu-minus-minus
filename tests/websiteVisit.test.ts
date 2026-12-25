import {
  beginWebsiteVisit,
  finishWebsiteVisit,
} from '../src/utils/websiteVisit';

let mockCookies: string | null;
let mockVersion: number;
let mockStuck = false;
let mockJar: Record<string, string>;
const mockUpdate = jest.fn((cookies: string) => {
  mockCookies = cookies;
});
const mockFinish = jest.fn();
jest.mock('../src/api/client', () => ({
  ZHIHU_ANTI_CRAWL_COOKIE: '__zse_ck',
  getCookieValue: (cookie: string, name: string) =>
    cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1],
  mergeCookieHeader: (cookie: string, added: string[]) =>
    [cookie, ...added].join('; '),
  readNativeAntiCrawlCookie: async (account: string) => {
    if (mockStuck) await new Promise(() => {});
    return mockJar.z_c0 === account ? mockJar.__zse_ck : undefined;
  },
}));
jest.mock('../src/store/useAuthStore', () => ({
  getAuthSessionVersion: () => mockVersion,
  useAuthStore: {
    getState: () => ({
      cookies: mockCookies,
      updateActiveAccountCookies: mockUpdate,
    }),
  },
}));
jest.mock('../src/utils/authSession', () => ({
  beginNativeLoginFlow: jest.fn(),
  finishNativeLoginFlow: () => mockFinish(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockCookies = 'z_c0=synthetic-a';
  mockVersion = 1;
  mockJar = { z_c0: 'synthetic-a', __zse_ck: 'synthetic-ck', other: 'x' };
});

test('keeps only the anti-crawl cookie, before the jar is reset', async () => {
  mockFinish.mockImplementationOnce(() =>
    expect(mockCookies).toBe('z_c0=synthetic-a; __zse_ck=synthetic-ck'),
  );
  beginWebsiteVisit();
  expect(await finishWebsiteVisit()).toBe(true);
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  expect(mockFinish).toHaveBeenCalledTimes(1);
});

test('keeps nothing when the website is signed in to another account', async () => {
  mockJar.z_c0 = 'synthetic-b';
  beginWebsiteVisit();
  expect(await finishWebsiteVisit()).toBe(false);
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(mockFinish).toHaveBeenCalledTimes(1);
});

test('resets the jar even when it cannot be read', async () => {
  jest.useFakeTimers();
  mockStuck = true;
  beginWebsiteVisit();
  const finished = finishWebsiteVisit();
  await jest.advanceTimersByTimeAsync(1900);
  expect(mockFinish).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(200);
  expect(await finished).toBe(false);
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(mockFinish).toHaveBeenCalledTimes(1);
  mockStuck = false;
  jest.useRealTimers();
});

test('keeps nothing when the app switched accounts meanwhile', async () => {
  beginWebsiteVisit();
  const finished = finishWebsiteVisit();
  mockVersion = 2;
  mockCookies = 'z_c0=synthetic-b';
  expect(await finished).toBe(false);
  expect(mockUpdate).not.toHaveBeenCalled();
});

test('reports nothing new when the cookie is missing or unchanged', async () => {
  beginWebsiteVisit();
  await finishWebsiteVisit();
  beginWebsiteVisit();
  expect(await finishWebsiteVisit()).toBe(false);
  delete mockJar.__zse_ck;
  beginWebsiteVisit();
  expect(await finishWebsiteVisit()).toBe(false);
  mockCookies = null;
  beginWebsiteVisit();
  expect(await finishWebsiteVisit()).toBe(false);
  expect(mockUpdate).toHaveBeenCalledTimes(1);
});

test('a page opened again at once keeps its own jar', async () => {
  beginWebsiteVisit();
  const first = finishWebsiteVisit();
  beginWebsiteVisit();
  expect(await first).toBe(false);
  expect(mockFinish).not.toHaveBeenCalled();
});
