import { getContentCollectionMetadata } from '@/api/zhihu/contentCollection';
import type { FeedItem } from '@/api/zhihu/feed';
import {
  getContentVoteCount,
  getContentVoteState,
} from '@/api/zhihu/votePayload';
import type { ZhihuTopicFeedItem, ZhihuTopicFeedTarget } from '@/types/zhihu';
import { getTargetFilterSignals } from '@/utils/contentFilterSignals';
import type { ContentFilterSignals } from '@/utils/feedFilter';

export interface TopicListEntry {
  item: FeedItem;
  signals: ContentFilterSignals;
}

export function parseTopicFeedItem(
  item: ZhihuTopicFeedItem,
): TopicListEntry | null {
  const target: ZhihuTopicFeedTarget = 'target' in item ? item.target : item;
  const type = target.type;
  let appType: 'answers' | 'articles' | 'pins' | 'questions' | null = null;
  if (type === 'answer') appType = 'answers';
  else if (type === 'article') appType = 'articles';
  else if (type === 'pin') appType = 'pins';
  else if (type === 'question') appType = 'questions';

  if (!appType || target.id == null || String(target.id).trim() === '')
    return null;

  // Extract content for pins (thoughts)
  let excerpt = target.excerpt || '';
  if (type === 'pin' && Array.isArray(target.content)) {
    const textContent = target.content.find(
      (content) => content.type === 'text',
    );
    excerpt = textContent
      ? (textContent.content ?? '')
      : target.content[0]?.content || '';
  } else if (type === 'pin' && typeof target.content === 'string') {
    excerpt ||= target.content;
  }

  // Extract images
  const image =
    target.thumbnail ||
    (target.topic_thumbnails && target.topic_thumbnails.length > 0
      ? target.topic_thumbnails[0]
      : null) ||
    target.content_img?.[0] ||
    (type === 'pin' && Array.isArray(target.content)
      ? target.content.find((content) => content.type === 'image')?.url
      : null);

  const signals = getTargetFilterSignals(target, true);
  return {
    signals,
    item: {
      id: String(target.id),
      answerType: signals.answerType,
      // 不回退到 excerpt_title：想法的 excerpt_title 是整段正文 HTML，会把标签原样
      // 显示成标题，正文摘要里又重复一遍。与推荐流一致，想法没有标题。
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
      excerpt,
      ...(appType === 'answers' &&
        Array.isArray(target.endorsements) && {
          endorsements: target.endorsements,
        }),
      image: image ?? null,
      voteCount: getContentVoteCount(appType, target) ?? 0,
      commentCount: target.comment_count || 0,
      ...getContentCollectionMetadata(target),
      voted: getContentVoteState(appType, target) ?? 0,
      type: appType,
    },
  };
}
