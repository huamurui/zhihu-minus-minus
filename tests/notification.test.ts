import type { ZhihuNotificationItem } from '../src/types/zhihu';
import {
  getNotificationBody,
  getNotificationKind,
  getNotificationNames,
  getNotificationPath,
  getNotificationQuote,
  groupNotifications,
  splitStickers,
} from '../src/utils/notification';

const base: ZhihuNotificationItem = {
  id: '10',
  type: 'synthetic',
  create_time: 1,
};

test.each([
  [{ extend: { text: '新格式' }, text: '旧格式' }, '新格式'],
  [{ text: '旧文字' }, '旧文字'],
  [{ title: '旧标题' }, '旧标题'],
  [{ sub_text: '旧副标题' }, '旧副标题'],
  [{ target: { text: '目标文字' } }, '目标文字'],
  [{ target: { title: '目标标题' } }, '目标标题'],
  ['字符串正文', '字符串正文'],
  [{}, '新的动态'],
])('keeps new and legacy notification text', (content, expected) => {
  expect(getNotificationBody({ ...base, content })).toBe(expected);
});

test('shows notification HTML as its visible text', () => {
  expect(
    getNotificationBody({
      ...base,
      content: { extend: { text: '<p>第一段[生气]</p><p>A &amp; B</p>' } },
    }),
  ).toBe('第一段[生气]\nA & B');
  expect(
    getNotificationQuote({
      ...base,
      content: {
        extend: { text: '回复内容' },
        target: { text: '<p>被回复的<b>回答</b></p>' },
      },
    }),
  ).toBe('被回复的回答');
});

test('does not quote the target again when it is the body', () => {
  expect(
    getNotificationQuote({
      ...base,
      content: { target: { text: '<p>同一段</p>' } },
    }),
  ).toBeNull();
});

test('uses canonical link routing for nested answer and article targets', () => {
  expect(
    getNotificationPath({
      ...base,
      content: {
        target: {
          link: 'https://www.zhihu.com/question/42/answer/84?source=synthetic',
        },
      },
    }),
  ).toBe('/answer/84');
  expect(
    getNotificationPath({
      ...base,
      target: {
        link: 'https://zhuanlan.zhihu.com/p/42',
      },
    }),
  ).toBe('/article/42');
  expect(
    getNotificationPath({
      ...base,
      target: { type: 'member', id: 'synthetic-user' },
    }),
  ).toBe('/user/synthetic-user');
  expect(
    getNotificationPath({ ...base, target: { type: 'answer' } }),
  ).toBeNull();
});

const actor = (name: string) => ({ name, url_token: name });

test.each([
  [[], undefined, null],
  [['甲'], 1, '甲'],
  [['甲', '乙'], 2, '甲、乙'],
  [['甲', '乙', '丙'], 3, '甲、乙 等 3 人'],
  // The server lists at most five people but counts all of them.
  [['甲', '乙', '丙', '丁', '戊'], 36, '甲、乙 等 36 人'],
  // One person who did it four times, not four people.
  [['甲'], 4, '甲'],
  [['甲', '乙', '丙'], undefined, '甲、乙 等 3 人'],
])('names who caused a merged notification: %j of %s', (names, count, text) => {
  expect(
    getNotificationNames({
      ...base,
      merge_count: count,
      content: { actors: names.map(actor) },
    }),
  ).toBe(text);
});

test.each([
  ['赞同了你的回答', 'vote'],
  ['喜欢了你的评论', 'like'],
  ['回复了回答下你的评论', 'comment'],
  ['评论了你的回答', 'comment'],
  ['关注了你', 'follow'],
  ['邀请你回答问题', 'invite'],
  ['内容违规处理通知', 'system'],
])('recognises the kind of 「%s」', (verb, kind) => {
  expect(getNotificationKind({ ...base, content: { verb } })).toBe(kind);
});

test('splits today from earlier at local midnight and marks card edges', () => {
  const now = new Date(2026, 11, 22, 9, 0).getTime();
  const at = (day: number, hour: number) =>
    new Date(2026, 11, day, hour).getTime() / 1000;
  const items = [at(22, 8), at(22, 0), at(21, 23), at(3, 1)].map(
    (create_time, index) => ({ ...base, id: index, create_time }),
  );
  expect(
    groupNotifications(items, now).map((row) =>
      row.type === 'header' ? row.title : [row.item.id, row.first, row.last],
    ),
  ).toEqual([
    '今天',
    [0, true, false],
    [1, false, true],
    '更早',
    [2, true, false],
    [3, false, true],
  ]);
});

test('needs no heading when nothing happened today', () => {
  const now = new Date(2026, 11, 22, 9, 0).getTime();
  expect(groupNotifications([], now)).toEqual([]);
  expect(groupNotifications([base], now).map((row) => row.type)).toEqual([
    'item',
  ]);
});

test('cuts sticker labels out of the text only when a picture exists', () => {
  const stickers = { '[捂脸]': 'https://pic.example/1.png' };
  expect(splitStickers('没绷住[捂脸]，[1] [未知]', stickers)).toEqual([
    { offset: 0, text: '没绷住' },
    { offset: 3, text: '[捂脸]', url: 'https://pic.example/1.png' },
    { offset: 7, text: '，[1] [未知]' },
  ]);
  expect(splitStickers('没绷住[捂脸]', undefined)).toEqual([
    { offset: 0, text: '没绷住[捂脸]' },
  ]);
});
