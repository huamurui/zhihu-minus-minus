import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', 'src');

/** 一屏最多一个主要按钮：每个页面的关注按钮按出现顺序登记级别。 */
const expected: Record<string, string[]> = {
  // 页面上唯一的关注，或与另一个主要按钮不会同时出现。
  'app/user/[id]/index.tsx': ['primary'],
  'components/profile/ProfileHeader.tsx': ['primary'],
  'components/AnswerDetailView.tsx': ['primary'],
  'app/pin/[id].tsx': ['primary'],
  // 文章作者是主要，文末的专栏卡片是次要。
  'app/article/[id].tsx': ['primary', 'neutral'],
  // 问题、话题、专栏，以及列表里重复出现的作者。
  'app/question/[id]/index.tsx': ['neutral', 'neutral'],
  'components/AnswerPreviewQuestionHeader.tsx': ['neutral'],
  'app/topic/[id].tsx': ['neutral'],
  'app/column/[id].tsx': ['neutral'],
  'components/UserCard.tsx': ['neutral'],
};

test('every follow button has the tier decided for its page', () => {
  const actual: Record<string, string[]> = {};
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.tsx')) continue;
    const usages = readFileSync(join(root, file), 'utf8').match(
      /<FollowButton\b[\s\S]*?\/>/g,
    );
    if (!usages) continue;
    actual[file.replaceAll('\\', '/')] = usages.map((usage) =>
      usage.includes('tone="neutral"') ? 'neutral' : 'primary',
    );
  }
  expect(actual).toEqual(expected);
});
