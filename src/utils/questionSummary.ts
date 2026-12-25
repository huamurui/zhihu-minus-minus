import type { FeedItem } from '@/api/zhihu';
import { formatDate } from './date';
import { formatCount } from './formatCount';

/** Keep only counts the server really sent; a missing one is not zero. */
export function getQuestionCounts(source: {
  answer_count?: unknown;
  follower_count?: unknown;
}): Pick<FeedItem, 'answerCount' | 'followerCount'> {
  return {
    ...(Number.isFinite(source.answer_count) && {
      answerCount: source.answer_count as number,
    }),
    ...(Number.isFinite(source.follower_count) && {
      followerCount: source.follower_count as number,
    }),
  };
}

/** The line that stands in for the votes and comments a question lacks. */
export function getQuestionSummary(
  item: Pick<
    FeedItem,
    'answerCount' | 'followerCount' | 'created_time' | 'actionText'
  >,
): string {
  return [
    item.answerCount !== undefined && `${formatCount(item.answerCount)} 个回答`,
    item.followerCount !== undefined &&
      `${formatCount(item.followerCount)} 人关注`,
    // The action line above the title already carries the date.
    !item.actionText && item.created_time && formatDate(item.created_time),
  ]
    .filter(Boolean)
    .join(' · ');
}
