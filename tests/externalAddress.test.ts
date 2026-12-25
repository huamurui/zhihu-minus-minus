import { describeExternalAddress } from '../src/utils/externalAddress';

test.each([
  [
    'http://data.un.org/Data.aspx?d=POP&f=tableCode%3a26',
    'data.un.org',
    'Data.aspx',
  ],
  [
    'https://digitallibrary.un.org/record/1306883?ln=en',
    'digitallibrary.un.org',
    'record/1306883',
  ],
  ['https://www.example.com/', 'example.com', ''],
  [
    'https://example.com/%E6%8A%A5%E5%91%8A/2020%20%E5%B9%B4.pdf',
    'example.com',
    '报告/2020 年.pdf',
  ],
  // An address in another encoding cannot be read, but still has to be shown.
  ['https://example.com/%B1%A8.html', 'example.com', '%B1%A8.html'],
  [
    'https://link.zhihu.com/?target=https%3A%2F%2Fexample.com%2Fdocs%2F',
    'example.com',
    'docs',
  ],
])('%s reads as its site and page', (url, site, page) => {
  expect(describeExternalAddress(url)).toMatchObject({ site, page });
});

test.each(['', 'not a url', 'mailto:someone@example.invalid'])(
  '%s is not the address of a page',
  (url) => expect(describeExternalAddress(url)).toBeNull(),
);

test.each([
  ['data.un.org/Data.aspx?...', true],
  ['data.un.org/Data…', true],
  ['http://data.un.org/Data.aspx?d=POP', true],
  ['data.un.org', true],
  ['data...', true],
  // Written by a person, even when it starts like the address.
  ['data', false],
  ['UNdata 人口普查', false],
  ['data.un.org 的人口数据', false],
])('the title "%s" is only the address: %s', (title, expected) => {
  const address = describeExternalAddress('http://data.un.org/Data.aspx?d=POP');
  expect(address?.isTitle(title)).toBe(expected);
});

test('a leading www. does not hide that the title is only the address', () => {
  const address = describeExternalAddress('https://www.example.com/news/1');
  expect(address?.isTitle('www.example.com/ne...')).toBe(true);
  expect(address?.isTitle('example.com/ne...')).toBe(true);
});
