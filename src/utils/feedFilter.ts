/**
 * 本地内容过滤管线。各列表只传入当前响应可用的信号，拿不到的信号视为没有。
 *
 * 规则分三类：
 *   - 推广/营销：盐选、广告平台、知乎学堂、微信引流、推广标注、机构号、广告主、预览插入回答
 *   - 自定义正则：匹配正文纯文本
 *   - 内容质量：三档强度阈值，按内容类型走组合条件，只用于首页推荐
 *
 * 豁免（关注作者 / 关注者赞过）判在所有规则之前。
 * 推荐流字段依据见 api/zhihu/feed.ts 的 FeedItem 注释。
 */

import { Parser } from 'htmlparser2';
import type { FeedItem } from '@/api/zhihu';
import { getInMemoryFeedKey } from '@/utils/feedIdentity';
import {
  type FilterRegexSource,
  getStructuredTextPayloads,
  matchesFeedRegex,
} from '@/utils/feedRegex';

const ADDITIONAL_FILTER_LISTS = new Set([
  'following',
  'topic',
  'question',
  'preview',
  'search',
  // 别人的收藏夹；自己收藏的只标出付费，不隐藏。
  'collection',
]);

export type FilterScope = 'recommend' | 'all';

export function supportsLocalFeedFilter(
  source: string,
  scope: FilterScope = 'recommend',
): boolean {
  return (
    source === 'recommend' ||
    (scope === 'all' && ADDITIONAL_FILTER_LISTS.has(source))
  );
}

export type FilterMode = 'collapse' | 'hide';
export type FilterQualityLevel = 'loose' | 'standard' | 'strict';

/** 由 useSettingsStore 的扁平字段派生出的过滤规则集。 */
export interface FeedFilterRules {
  /** 推广 / 营销类开关 */
  blockPaid: boolean;
  blockAdPlatform: boolean;
  blockZhihuSchool: boolean;
  blockWeChat: boolean;
  blockLabeled: boolean;
  blockOrgAuthor: boolean;
  blockAdvertiser: boolean;
  /** 仅回答预览提供对应信号。 */
  blockInsertedAnswer?: boolean;
  /** 内容质量过滤总开关 */
  enableQuality: boolean;
  qualityLevel: FilterQualityLevel;
  /** 自定义正则源；空数组表示不启用。 */
  regexPatterns: string[];
  /** 永不过滤（豁免） */
  keepFollowing: boolean;
  keepUpvotedByFollowee: boolean;
}

export interface ContentListFilterOptions {
  enabled: boolean;
  scope: FilterScope;
  mode: FilterMode;
  rules: FeedFilterRules;
}

export interface ContentFilterSignals extends FilterRegexSource {
  url?: string;
  answerType?: string;
  isAdPromotion?: boolean;
  isLabeled?: boolean;
  isOrgAuthor?: boolean;
  isAdvertiser?: boolean;
  isInsertedAnswer?: boolean;
  isFollowingAuthor?: boolean;
  upvotedByFollowee?: boolean;
  type?: FeedItem['type'];
  voteCount?: number;
  answerCount?: number;
  followerCount?: number;
}

export type FilterCategory = 'ad' | 'quality' | 'regex';

export interface FilterVerdict {
  /** null = 保留；非空字符串为人类可读过滤原因。 */
  reason: string | null;
  category: FilterCategory;
}

const KEEP: FilterVerdict = { reason: null, category: 'ad' };

/** 折叠模式下合并连续命中项形成的占位行。 */
export interface CollapsedGroup<T = FeedItem> {
  kind: 'collapsed';
  /** 由组内内容的 key 组成，折叠和展开时使用同一个 key。 */
  groupKey: string;
  items: T[];
  /** 去重后的原因文案列表。 */
  reasons: string[];
}

export type FilteredListItem<T> = T | CollapsedGroup<T>;
export type FilteredFeedItem = FilteredListItem<FeedItem>;

/**
 * 三档强度阈值。「标准」采用 Zhihu++ 实测值。
 * 问题类型当且仅当 answerCount / followerCount 缺失时跳过判定——
 * 推荐流几乎不返回 question 类型的 feed 项，缺失即保留，避免误杀。
 */
const QUALITY_THRESHOLDS: Record<
  FilterQualityLevel,
  {
    answerVote: number;
    articleVote: number;
    pinVote: number;
    questionAnswer: number;
    questionFollower: number;
  }
> = {
  loose: {
    answerVote: 5,
    articleVote: 10,
    pinVote: 10,
    questionAnswer: 3,
    questionFollower: 20,
  },
  standard: {
    answerVote: 10,
    articleVote: 20,
    pinVote: 20,
    questionAnswer: 5,
    questionFollower: 50,
  },
  strict: {
    answerVote: 50,
    articleVote: 50,
    pinVote: 50,
    questionAnswer: 10,
    questionFollower: 100,
  },
};

/** 首页推荐和设置页统计共用推荐流判定。 */
export function evaluateFeedItem(
  item: FeedItem,
  rules: FeedFilterRules,
): FilterVerdict {
  return evaluateContentSignals(item, rules, true);
}

function evaluateContentSignals(
  item: ContentFilterSignals,
  rules: FeedFilterRules,
  includeQuality: boolean,
): FilterVerdict {
  // 豁免最先：放在后面会导致关注作者的低赞内容先命中质量规则。
  if (rules.keepFollowing && item.isFollowingAuthor) return KEEP;
  if (rules.keepUpvotedByFollowee && item.upvotedByFollowee) return KEEP;

  if (rules.blockInsertedAnswer && item.isInsertedAnswer) {
    return { reason: '插在同一问题回答之间的其他问题回答', category: 'ad' };
  }
  if (rules.blockPaid && item.answerType === 'PAID') {
    return { reason: '知乎盐选付费内容', category: 'ad' };
  }
  const marketing = getMarketingSignals(item, rules);
  if (rules.blockAdPlatform && (item.isAdPromotion || marketing.adPlatform)) {
    return { reason: '知乎广告平台推广', category: 'ad' };
  }
  if (rules.blockZhihuSchool && marketing.school) {
    return { reason: '知乎学堂课程卡片', category: 'ad' };
  }
  if (rules.blockWeChat && marketing.weChat) {
    return { reason: '微信公众号引流文章', category: 'ad' };
  }
  if (rules.blockLabeled && item.isLabeled) {
    return { reason: '带推广标记的内容', category: 'ad' };
  }
  if (rules.blockOrgAuthor && item.isOrgAuthor) {
    return { reason: '机构号发布的内容', category: 'ad' };
  }
  if (rules.blockAdvertiser && item.isAdvertiser) {
    return { reason: '广告主发布的内容', category: 'ad' };
  }

  if (matchesFeedRegex(item, rules.regexPatterns)) {
    return { reason: '命中自定义正则', category: 'regex' };
  }

  if (includeQuality && rules.enableQuality) {
    const reason = qualityReason(item, QUALITY_THRESHOLDS[rules.qualityLevel]);
    if (reason) return { reason, category: 'quality' };
  }

  return KEEP;
}

function parseLink(value: string): URL | undefined {
  try {
    const link = new URL(value.startsWith('//') ? `https:${value}` : value);
    if (link.protocol === 'https:' || link.protocol === 'http:') return link;
  } catch {
    // 相对路径或无效链接没有可判定的域名。
  }
}

function isSchoolLink(link: URL): boolean {
  return (
    link.hostname === 'd.zhihu.com' ||
    ((link.hostname === 'www.zhihu.com' || link.hostname === 'zhihu.com') &&
      link.pathname.startsWith('/xen/market/'))
  );
}

function hasSchoolHref(html: string): boolean {
  if (!html.includes('/xen/market/')) return false;
  let found = false;
  const parser = new Parser({
    onopentag(_name, { href }) {
      if (found || !href) return;
      const link = parseLink(href);
      found = link != null && isSchoolLink(link);
    },
  });
  parser.end(html);
  return found;
}

function getMarketingSignals(
  item: ContentFilterSignals,
  rules: FeedFilterRules,
) {
  let adPlatform = false;
  let school = false;
  let weChat = false;
  if (!rules.blockAdPlatform && !rules.blockZhihuSchool && !rules.blockWeChat)
    return { adPlatform, school, weChat };

  const inspectHtml = (html: string) => {
    if (rules.blockAdPlatform) adPlatform ||= html.includes('xg.zhihu.com');
    if (rules.blockZhihuSchool) {
      school ||=
        html.includes('d.zhihu.com') ||
        html.includes('data-edu-card-id') ||
        hasSchoolHref(html);
    }
    if (rules.blockWeChat) weChat ||= html.includes('mp.weixin.qq.com');
  };
  const inspectLink = (href: string | undefined) => {
    if (!href) return;
    const link = parseLink(href);
    if (!link) return;
    adPlatform ||= rules.blockAdPlatform && link.hostname === 'xg.zhihu.com';
    school ||= rules.blockZhihuSchool && isSchoolLink(link);
    weChat ||= rules.blockWeChat && link.hostname === 'mp.weixin.qq.com';
  };

  if (typeof item.content === 'string') inspectHtml(item.content);
  else if (Array.isArray(item.content)) {
    for (const segment of item.content) {
      if (typeof segment.content === 'string') inspectHtml(segment.content);
      if (typeof segment.url === 'string') inspectLink(segment.url);
    }
  }
  if (typeof item.snippetHtml === 'string') inspectHtml(item.snippetHtml);
  inspectLink(item.url);

  for (const segment of item.structuredContent?.segments ?? []) {
    if (segment.type === 'card') {
      school ||=
        rules.blockZhihuSchool && segment.card.card_type === 'edu-card';
      inspectLink(segment.card.url);
    }
    for (const payload of getStructuredTextPayloads(segment)) {
      for (const mark of payload.marks) {
        if (mark.type === 'link') inspectLink(mark.link.href);
      }
    }
  }
  return { adPlatform, school, weChat };
}

type QualityThreshold = (typeof QUALITY_THRESHOLDS)[FilterQualityLevel];

function qualityReason(
  item: ContentFilterSignals,
  t: QualityThreshold,
): string | null {
  switch (item.type) {
    case 'answers':
      if (item.voteCount != null && item.voteCount < t.answerVote)
        return `赞同数 < ${t.answerVote}`;
      return null;
    case 'articles':
      if (item.voteCount != null && item.voteCount < t.articleVote)
        return `赞同数 < ${t.articleVote}`;
      return null;
    case 'pins':
      if (item.voteCount != null && item.voteCount < t.pinVote)
        return `赞同数 < ${t.pinVote}`;
      return null;
    case 'questions':
      if (item.answerCount == null || item.followerCount == null) return null;
      if (
        item.answerCount < t.questionAnswer &&
        item.followerCount < t.questionFollower
      ) {
        return `回答数 < ${t.questionAnswer} / 关注数 < ${t.questionFollower}`;
      }
      return null;
    default:
      return null;
  }
}

/** 只有推荐流会执行质量规则。未覆盖的列表直接保留原始数组。 */
export function applyContentListFilter<T>(
  items: T[],
  source: string,
  options: ContentListFilterOptions,
  getSignals: (item: T) => ContentFilterSignals | undefined,
  getKey: (item: T) => string,
): FilteredListItem<T>[] {
  if (!options.enabled || !supportsLocalFeedFilter(source, options.scope)) {
    return items;
  }
  return groupFilteredItems(items, options.mode, getKey, (item) => {
    const signals = getSignals(item);
    return signals
      ? evaluateContentSignals(signals, options.rules, source === 'recommend')
          .reason
      : null;
  });
}

export function applyFeedFilter(
  items: FeedItem[],
  rules: FeedFilterRules,
  mode: FilterMode,
): FilteredFeedItem[] {
  return groupFilteredItems(
    items,
    mode,
    (item) => getInMemoryFeedKey(item) || item.id,
    (item) => evaluateFeedItem(item, rules).reason,
  );
}

function groupFilteredItems<T>(
  items: T[],
  mode: FilterMode,
  getKey: (item: T) => string,
  getReason: (item: T) => string | null,
): FilteredListItem<T>[] {
  if (mode === 'hide') return items.filter((item) => getReason(item) === null);

  const out: FilteredListItem<T>[] = [];
  let pending: { items: T[]; reasons: Set<string> } | null = null;

  const flush = () => {
    if (!pending) return;
    out.push({
      kind: 'collapsed',
      groupKey: `collapsed:${pending.items.map(getKey).join(',')}`,
      items: pending.items,
      reasons: Array.from(pending.reasons),
    });
    pending = null;
  };

  for (const item of items) {
    const reason = getReason(item);
    if (reason === null) {
      flush();
      out.push(item);
    } else {
      if (!pending) pending = { items: [], reasons: new Set() };
      pending.items.push(item);
      pending.reasons.add(reason);
    }
  }
  flush();
  return out;
}

/** 判断列表项是否为折叠占位行。 */
export function isCollapsedGroup<T>(
  item: FilteredListItem<T>,
): item is CollapsedGroup<T> {
  return (
    typeof item === 'object' &&
    item !== null &&
    'kind' in item &&
    item.kind === 'collapsed'
  );
}

/** 供设置页「实时效果条」估算过滤率与原因分布，不发请求。 */
export interface FilterStats {
  total: number;
  filtered: number;
  rate: number; // 0 ~ 1
  reasons: Record<string, number>;
}

export function computeFilterStats(
  items: FeedItem[],
  rules: FeedFilterRules,
): FilterStats {
  let filtered = 0;
  const reasons: Record<string, number> = {};
  for (const item of items) {
    const v = evaluateFeedItem(item, rules);
    if (v.reason !== null) {
      filtered += 1;
      reasons[v.reason] = (reasons[v.reason] ?? 0) + 1;
    }
  }
  const total = items.length;
  return { total, filtered, rate: total === 0 ? 0 : filtered / total, reasons };
}
