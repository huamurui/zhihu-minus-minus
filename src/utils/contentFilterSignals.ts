import type {
  ZhihuPlainPreviewAnswer,
  ZhihuPreviewAnswer,
  ZhihuPreviewAnswerMetadata,
} from '@/api/zhihu/answerPreview';
import { isPaidContent } from '@/utils/paidContent';
import type { ContentFilterSignals } from './feedFilter';
import type { FilterRegexSource } from './feedRegex';

type FilterTarget = {
  content?: FilterRegexSource['content'];
  excerpt?: string;
  url?: string;
  answer_type?: unknown;
  comment_permission?: unknown;
  paid_info?: unknown;
  content_need_truncated?: boolean;
  is_labeled?: boolean;
  author?: {
    is_org?: boolean;
    is_advertiser?: boolean;
    is_following?: boolean;
  };
  relationship?: {
    voting?: number;
    upvoted_followee_ids?: readonly unknown[] | null;
    upvoted_followees?: readonly unknown[] | null;
  } | null;
};

type FilterMetadata = Pick<
  ContentFilterSignals,
  | 'answerType'
  | 'contentNeedTruncated'
  | 'isLabeled'
  | 'isOrgAuthor'
  | 'isAdvertiser'
  | 'isFollowingAuthor'
  | 'upvotedByFollowee'
>;

/** 推荐、关注及其余列表共用响应字段的归一化方式。 */
export function getTargetFilterMetadata(target: FilterTarget): FilterMetadata {
  // answer_type 的大小写因接口而异，付费的统一成 PAID。
  const answerType =
    typeof target.answer_type === 'string'
      ? target.answer_type.toUpperCase()
      : undefined;
  return {
    answerType: isPaidContent(target) ? 'PAID' : answerType,
    contentNeedTruncated: target.content_need_truncated,
    isLabeled: Boolean(target.is_labeled),
    isOrgAuthor: Boolean(target.author?.is_org),
    isAdvertiser: Boolean(target.author?.is_advertiser),
    isFollowingAuthor: Boolean(target.author?.is_following),
    upvotedByFollowee:
      (target.relationship?.upvoted_followee_ids?.length ?? 0) > 0,
  };
}

export function getTargetFilterSignals(
  target: FilterTarget,
  useExcerpt = false,
): ContentFilterSignals {
  const metadata = getTargetFilterMetadata(target);
  return {
    ...metadata,
    upvotedByFollowee:
      metadata.upvotedByFollowee ||
      (target.relationship?.upvoted_followees?.length ?? 0) > 0,
    content: target.content,
    snippetHtml: useExcerpt ? target.excerpt : undefined,
    url: target.url,
  };
}

type PreviewBody =
  | Pick<ZhihuPreviewAnswer, 'structuredContent' | 'answerType'>
  | Pick<
      ZhihuPlainPreviewAnswer,
      'content' | 'contentNeedTruncated' | 'answerType'
    >;

export function getPreviewFilterSignals(
  item: PreviewBody &
    Partial<
      Pick<
        ZhihuPreviewAnswerMetadata,
        'isFollowingAuthor' | 'upvotedByFollowee'
      >
    > & { author?: { is_org?: boolean; id: string } },
  isInsertedAnswer = false,
): ContentFilterSignals {
  // 只读列表响应中的初始正文。展开后续取的段落只用于阅读，避免读到一半被过滤。
  if ('structuredContent' in item) {
    return {
      structuredContent: item.structuredContent,
      answerType: item.answerType,
      isOrgAuthor: item.author?.is_org,
      isFollowingAuthor: item.isFollowingAuthor,
      upvotedByFollowee: item.upvotedByFollowee,
      isInsertedAnswer,
    };
  }
  return { ...item, isInsertedAnswer };
}
