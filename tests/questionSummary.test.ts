import {
  getQuestionCounts,
  getQuestionSummary,
} from '../src/utils/questionSummary';

const created_time = new Date(2023, 4, 1, 12).getTime() / 1000;

test.each([
  [
    { answerCount: 12, followerCount: 30, created_time },
    '12 个回答 · 30 人关注 · 2023-05-01',
  ],
  [{ answerCount: 0, followerCount: 23000 }, '0 个回答 · 2.3万 人关注'],
  [
    { answerCount: 12, created_time, actionText: '提了问题 · 2023-05-01' },
    '12 个回答',
  ],
  [{ created_time }, '2023-05-01'],
  [{}, ''],
])('summarises %j as 「%s」', (item, expected) => {
  expect(getQuestionSummary(item)).toBe(expected);
});

test('never turns a missing count into zero', () => {
  expect(getQuestionCounts({ answer_count: 0 })).toEqual({ answerCount: 0 });
  expect(getQuestionCounts({ follower_count: null })).toEqual({});
});
