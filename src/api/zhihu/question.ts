import { useAuthStore } from '@/store/useAuthStore';
import type { ZhihuPaging, ZhihuQuestion } from '@/types/zhihu';
import apiClient, {
  type ApiRequestOptions,
  hasAuthenticationCookie,
} from '../client';
import type {
  AnswerDetail,
  AnswerQuestion,
  QuestionAnswersResponse,
} from './answer';
import { ANSWER_FILTER_INCLUDE } from './answerPager';
import {
  buildZhihuAppQuestionFeedsUrl,
  buildZhihuAppQuestionUrl,
  buildZhihuAppRelatedObjectsUrl,
  getZhihuAppEndpointHeaders,
} from './appApi';
import {
  createPublishingTraceId,
  type PublishedContentResult,
  parsePublishedContentResult,
} from './publishing';
import {
  normalizeZhihuAppQuestionFeeds,
  type ZhihuAppQuestionFeedsResponse,
} from './questionFeed';

export type ZhihuQuestionBrief = AnswerQuestion;
export type ZhihuAnswer = AnswerDetail;
export type ZhihuAnswersPaging = ZhihuPaging;
export type ZhihuAnswersResponse = QuestionAnswersResponse;

export interface ZhihuQuestionDetail extends ZhihuQuestion {
  detail?: string;
  excerpt?: string;
  answer_count?: number;
  comment_count?: number;
  follower_count?: number;
  visit_count?: number;
  link_card_info?: Record<string, string>;
}

export interface ZhihuAppRelatedObject {
  id?: string | number;
  type?: string;
  target?: Record<string, unknown>;
}

export interface ZhihuAppRelatedObjectsResponse {
  data: ZhihuAppRelatedObject[];
  paging?: ZhihuPaging;
}

export const QUESTION_INCLUDE =
  'detail,excerpt,answer_count,comment_count,follower_count,visit_count,topics,relationship.is_following,relationship.is_author,relationship.is_anonymous,relationship.voting,relationship.is_thanked,relationship.is_nothelp,relationship.my_answer';

export const getQuestion = async (
  id: string | number,
  include?: string,
  options: ApiRequestOptions = {},
): Promise<ZhihuQuestionDetail> => {
  if (hasAuthenticationCookie(useAuthStore.getState().cookies)) {
    const res = await apiClient.get<ZhihuQuestionDetail>(`/questions/${id}`, {
      signal: options.signal,
      params: { include: include || QUESTION_INCLUDE },
    });
    return res.data;
  }

  const url = buildZhihuAppQuestionUrl(id, include);
  const res = await apiClient.get<ZhihuQuestionDetail>(url, {
    signal: options.signal,
    headers: getZhihuAppEndpointHeaders(url),
  });
  return res.data;
};

/** Only a public feed of the same question may receive the App session. */
function getQuestionFeedNextUrl(id: string | number, next: string): string {
  let url: URL;
  try {
    url = new URL(next, 'https://api.zhihu.com');
  } catch {
    throw new Error('回答列表分页地址无效');
  }
  if (
    url.origin !== 'https://api.zhihu.com' ||
    url.username ||
    url.password ||
    url.pathname !== `/questions/${encodeURIComponent(String(id))}/feeds`
  )
    throw new Error('回答列表分页地址无效');
  return url.href;
}

/** 问题页回答列表要的字段；分组规则见 ANSWER_FILTER_INCLUDE。 */
export const QUESTION_ANSWERS_INCLUDE = `${ANSWER_FILTER_INCLUDE};data[*].excerpt,endorsements,voteup_count,comment_count,favlists_count,created_time,updated_time,ip_info,segment_infos,link_card_info;data[*].author.name,avatar_url,headline;data[*].relationship.voting,is_author,is_favorited`;

export const getQuestionAnswers = async (
  id: string | number,
  pageParam: number | string,
  sortBy: 'default' | 'created',
  include: string,
  options: ApiRequestOptions = {},
): Promise<QuestionAnswersResponse> => {
  const isAuthenticated = hasAuthenticationCookie(
    useAuthStore.getState().cookies,
  );
  if (isAuthenticated) {
    const offset =
      typeof pageParam === 'number'
        ? pageParam
        : Number(
            new URL(pageParam, 'https://api.zhihu.com').searchParams.get(
              'offset',
            ) || 0,
          );
    const res = await apiClient.get<QuestionAnswersResponse>(
      `/questions/${id}/answers`,
      {
        signal: options.signal,
        params: { include, limit: 20, offset, sort_by: sortBy },
      },
    );
    return res.data;
  }

  const url =
    typeof pageParam === 'string'
      ? getQuestionFeedNextUrl(id, pageParam)
      : buildZhihuAppQuestionFeedsUrl(id, {
          order: sortBy === 'created' ? 'updated' : 'default',
          limit: 10,
          offset: pageParam,
        });
  const res = await apiClient.get<ZhihuAppQuestionFeedsResponse>(url, {
    signal: options.signal,
    headers: getZhihuAppEndpointHeaders(url),
  });
  return normalizeZhihuAppQuestionFeeds(res.data);
};

export const getRelatedQuestionObjects = async (
  id: string | number,
  isSearch = false,
): Promise<ZhihuAppRelatedObjectsResponse> => {
  const url = buildZhihuAppRelatedObjectsUrl(id, { is_search: isSearch });
  const res = await apiClient.get<ZhihuAppRelatedObjectsResponse>(url, {
    headers: getZhihuAppEndpointHeaders(url),
  });
  return res.data;
};

export const followQuestion = async (id: string | number) => {
  const res = await apiClient.post(`/questions/${id}/followers`);
  return res.data;
};

export const unfollowQuestion = async (id: string | number) => {
  const res = await apiClient.delete(`/questions/${id}/followers`);
  return res.data;
};

export const createQuestion = async (
  title: string,
  html: string,
): Promise<PublishedContentResult> => {
  const payload = {
    action: 'question',
    data: {
      publish: { traceId: createPublishingTraceId() },
      draft: { isPublished: false, disabled: 1 },
      question: {
        title,
        detail: html,
        topics: [],
        is_anonymous: false,
      },
    },
  };

  const res = await apiClient.post('/content/publish', payload);
  return parsePublishedContentResult(res.data);
};
