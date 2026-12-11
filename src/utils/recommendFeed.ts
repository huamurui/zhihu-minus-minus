import { getContentCollectionMetadata } from '@/api/zhihu/contentCollection';
import type { FeedItem, RawFeedItem, RawFeedTarget } from '@/api/zhihu/feed';
import {
  getContentVoteCount,
  getContentVoteState,
} from '@/api/zhihu/votePayload';
import { getTargetFilterMetadata } from '@/utils/contentFilterSignals';

/** 只保留明确的推广卡片标记，不把投放参数或追踪 URL 带入本地 Feed 缓存。 */
export function hasAdPromotion(value: unknown): boolean {
  let promotion: unknown = value;
  if (typeof value === 'string') {
    try {
      promotion = JSON.parse(value);
    } catch {
      return false;
    }
  }
  return (
    typeof promotion === 'object' &&
    promotion !== null &&
    !Array.isArray(promotion) &&
    'is_card' in promotion &&
    promotion.is_card === true
  );
}

export function parseRecommendData(item: RawFeedItem): FeedItem | null {
  const target = (item.target || item) as unknown as RawFeedTarget;
  const type = target.type;
  const stableId = target.id?.toString().trim();
  let appType: 'answers' | 'articles' | 'pins' | 'questions' | null = null;
  if (type === 'answer') appType = 'answers';
  else if (type === 'article') appType = 'articles';
  else if (type === 'pin') appType = 'pins';
  else if (type === 'question') appType = 'questions';

  if (!appType) return null;

  return {
    id: stableId || Math.random().toString(),
    isIdStable: Boolean(stableId),
    title: target.question?.title || target.title || '',
    questionId:
      target.question?.id?.toString() ||
      (type === 'question' ? target.id?.toString() : ''),
    author: {
      id: target.author?.id || '',
      url_token: target.author?.url_token || '',
      name: target.author?.name || '匿名用户',
      avatar:
        target.author?.avatar_url ||
        'https://picx.zhimg.com/v2-abed1a8c04700ba7d72b45195223e0ff_l.jpg',
      headline: target.author?.headline || '',
    },
    excerpt:
      target.excerpt ||
      (Array.isArray(target.content)
        ? target.content[0]?.content
        : target.content) ||
      '',
    content: target.content || '',
    created_time: target.created_time,
    updated_time: target.updated_time,
    ...(appType === 'answers' &&
      Array.isArray(target.endorsements) && {
        endorsements: target.endorsements,
      }),
    image:
      target.thumbnail ||
      (target.content_img && target.content_img.length > 0
        ? target.content_img[0]
        : null),
    voteCount: getContentVoteCount(appType, target) ?? 0,
    commentCount: target.comment_count || 0,
    ...getContentCollectionMetadata(target),
    voted: getContentVoteState(appType, target) ?? 0,
    type: appType,
    topics: target.topics?.map((topic) => ({
      id: topic.id,
      name: topic.name,
    })),
    ...getTargetFilterMetadata(target),
    isAdPromotion: hasAdPromotion(item.promotion_extra),
    boundTopicIds: target.question?.bound_topic_ids,
    // question 类型 target 自身即 question，答案/文章则从嵌套 question 读取
    answerCount:
      type === 'question' ? target.answer_count : target.question?.answer_count,
    followerCount:
      type === 'question'
        ? target.follower_count
        : target.question?.follower_count,
  };
}
