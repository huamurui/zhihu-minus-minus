import { parseZhihuStructuredContent } from '../src/features/rich-content/structuredContent';
import {
  getPreviewFilterSignals,
  getTargetFilterSignals,
} from '../src/utils/contentFilterSignals';
import {
  applyContentListFilter,
  type ContentFilterSignals,
  type ContentListFilterOptions,
} from '../src/utils/feedFilter';

const PAGING =
  '{"is_end":true,"is_start":true,"next":"","previous":"","totals":0}';

const options: ContentListFilterOptions = {
  enabled: true,
  scope: 'all',
  mode: 'collapse',
  rules: {
    blockPaid: true,
    blockAdPlatform: true,
    blockZhihuSchool: true,
    blockWeChat: true,
    blockLabeled: true,
    blockOrgAuthor: true,
    blockAdvertiser: true,
    enableQuality: true,
    qualityLevel: 'strict',
    regexPatterns: ['合成关键词'],
    keepFollowing: true,
    keepUpvotedByFollowee: true,
  },
};

const htmlBodies = [
  '<a href="https://www.zhihu.com/xen/market/course">课程</a>',
  '<a href="https://xg.zhihu.com/demo">广告</a>',
  '<a href="https://mp.weixin.qq.com/demo">微信</a>',
  '<p>合成关键词</p>',
  '<p>低赞内容</p>',
];

function htmlSignals(source: string): ContentFilterSignals[] {
  return htmlBodies.map((html) => {
    if (source === 'following' || source === 'recommend')
      return { content: html };
    if (source === 'search')
      return getTargetFilterSignals({ excerpt: html }, true);
    return getTargetFilterSignals({ content: html }, source === 'topic');
  });
}

function previewSignals(): ContentFilterSignals[] {
  const link = (href: string) => ({
    type: 'link',
    start_index: 0,
    end_index: 2,
    link: { href, link_type: 'text', icon_name: '' },
  });
  return [
    {
      id: 'card',
      type: 'card',
      card: {
        card_type: 'edu-card',
        title: '课程',
        url: 'https://example.invalid/course',
      },
    },
    {
      id: 'heading',
      type: 'heading',
      heading: {
        level: 2,
        text: '广告',
        marks: [link('https://xg.zhihu.com/demo')],
      },
    },
    {
      id: 'list',
      type: 'list_node',
      list_node: {
        type: 'ordered',
        items: [
          {
            indent_level: 1,
            text: '微信',
            marks: [link('https://mp.weixin.qq.com/demo')],
          },
        ],
      },
    },
    {
      id: 'regex',
      type: 'paragraph',
      paragraph: { pid: 'regex', text: '合成关键词' },
    },
    {
      id: 'clean',
      type: 'paragraph',
      paragraph: { pid: 'clean', text: '低赞内容' },
    },
  ].map((segment) =>
    getPreviewFilterSignals({
      structuredContent: parseZhihuStructuredContent({
        paging: PAGING,
        segments: [segment],
      }),
    }),
  );
}

function outcomes(
  source: string,
  signals: ContentFilterSignals[],
  overrides: Partial<ContentListFilterOptions> = {},
) {
  const ids = ['course', 'platform', 'wechat', 'regex', 'low-vote'];
  return applyContentListFilter(
    ids,
    source,
    { ...options, ...overrides },
    (id) => {
      const signal = signals[ids.indexOf(id)];
      return signal && { ...signal, type: 'answers', voteCount: 0 };
    },
    (id) => id,
  );
}

describe.each(['following', 'topic', 'question', 'preview', 'search'])(
  '%s list',
  (source) => {
    const signals = () =>
      source === 'preview' ? previewSignals() : htmlSignals(source);

    test('keeps all items at the default scope', () => {
      expect(outcomes(source, signals(), { scope: 'recommend' })).toEqual([
        'course',
        'platform',
        'wechat',
        'regex',
        'low-vote',
      ]);
    });

    test('collapses marketing and regex matches while leaving low-vote content visible', () => {
      expect(outcomes(source, signals())).toEqual([
        expect.objectContaining({
          kind: 'collapsed',
          items: ['course', 'platform', 'wechat', 'regex'],
          reasons: [
            '知乎学堂课程卡片',
            '知乎广告平台推广',
            '微信公众号引流文章',
            '命中自定义正则',
          ],
        }),
        'low-vote',
      ]);
    });

    test('hides marketing and regex matches while leaving low-vote content visible', () => {
      expect(outcomes(source, signals(), { mode: 'hide' })).toEqual([
        'low-vote',
      ]);
    });
  },
);

test('keeps the quality rule active for recommendations in either scope', () => {
  for (const scope of ['recommend', 'all'] as const) {
    expect(
      outcomes('recommend', htmlSignals('recommend'), { scope, mode: 'hide' }),
    ).toEqual([]);
  }
});

test('leaves out-of-scope lists and the master switch off unfiltered', () => {
  const signals = htmlSignals('following');
  const all = ['course', 'platform', 'wechat', 'regex', 'low-vote'];
  expect(outcomes('following', signals, { enabled: false })).toEqual(all);
  for (const source of [
    'hot',
    'local',
    'profile',
    'favorites',
    'history',
    'column',
    'daily',
  ]) {
    expect(outcomes(source, signals)).toEqual(all);
  }
});

test.each([
  ['https://zhihu.com/xen/market/course', true],
  ['https://www.zhihu.com/xen/market/course', true],
  ['https://d.zhihu.com/legacy', true],
  ['https://zhihu.com.example.invalid/xen/market/course', false],
  ['https://example.invalid/?next=https://zhihu.com/xen/market/course', false],
  ['https://www.zhihu.com/xen/marketing/course', false],
])('checks the structured course link host and path for %s', (url, blocked) => {
  const signals = getPreviewFilterSignals({
    structuredContent: parseZhihuStructuredContent({
      paging: PAGING,
      segments: [{ id: 'card', type: 'card', card: { title: '课程', url } }],
    }),
  });
  expect(
    outcomes('preview', [signals], { mode: 'hide' }).includes('course'),
  ).toBe(!blocked);
});
