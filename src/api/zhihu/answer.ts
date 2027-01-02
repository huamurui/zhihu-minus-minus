import type {
  ZhihuActionResponse,
  ZhihuAuthor,
  ZhihuEndorsement,
  ZhihuPaging,
  ZhihuQuestion,
  ZhihuSegmentInfo,
} from '@/types/zhihu';
import apiClient from '../client';
import type {
  CommentAuthor,
  CommentItem,
  CommentMember,
  CommentPaging,
} from './comment';
import {
  createPublishingTraceId,
  getPublishingTextLength,
  type PublishedContentApiResponse,
  type PublishedContentResult,
  parsePublishedContentResult,
} from './publishing';
import type { ZhihuVoteResponse } from './voters';

export interface AnswerQuestion extends Omit<ZhihuQuestion, 'relationship'> {
  relationship?: ZhihuQuestion['relationship'] | null;
}

interface AnswerReactionRelation {
  current_user_is_navigator?: boolean;
  faved?: boolean;
  following?: boolean;
  is_author?: boolean;
  is_navigator_vote?: boolean;
  liked?: boolean;
  subcribed?: boolean;
  vote?: string;
  vote_next_step?: string;
}

interface AnswerReactionStatistics {
  applaud_count?: number;
  bullet_count?: number;
  comment_count?: number;
  down_vote_count?: number;
  favorites?: number;
  interest_play_count?: number;
  like_count?: number;
  plaincontent_like_count?: number;
  plaincontent_vote_up_count?: number;
  play_count?: number;
  pv_count?: number;
  question_answer_count?: number;
  question_follower_count?: number;
  republishers?: string[];
  share_count?: number;
  subscribe_count?: number;
  up_vote_count?: number;
}

interface AnswerBizExt {
  share_guide?: {
    has_positive_bubble?: boolean;
    has_time_bubble?: boolean;
    hit_share_guide_cluster?: boolean;
  };
}

export interface AnswerDetail {
  id: string | number;
  type?: 'answer';
  answer_type?: string;
  question?: AnswerQuestion;
  author: ZhihuAuthor;
  content: string;
  editable_content?: string;
  excerpt: string;
  created_time: number;
  created_time_name?: string;
  updated_time?: number;
  voteup_count: number;
  comment_count: number;
  favlists_count?: number;
  thanks_count?: number;
  visited_count?: number;
  reaction?: {
    image_reactions?: Record<
      string,
      { is_liked?: boolean; like_count?: number }
    >;
    relation?: AnswerReactionRelation;
    statistics?: AnswerReactionStatistics;
  };
  relationship?: {
    upvoted_followees?: ZhihuAuthor[];
    is_author?: boolean;
    is_favorited?: boolean;
    is_thanked?: boolean;
    voting?: number;
  };
  segment_infos?: ZhihuSegmentInfo[];
  endorsements?: ZhihuEndorsement[];
  can_comment?: {
    status: boolean;
    reason: string;
  };
  allow_segment_interaction?: number;
  content_need_truncated?: boolean;
  extras?: string;
  force_login_when_click_read_more?: boolean;
  is_collapsed?: boolean;
  is_copyable?: boolean;
  is_jump_native?: boolean;
  url?: string;
  thumbnail?: string;
  thumbnail_info?: { thumbnails?: unknown[] };
  content_img?: string[];
  biz_ext?: AnswerBizExt;
  ip_info?: string;
  paid_info?: {
    type?: string;
    content?: string;
    has_purchased?: boolean;
  } | null;
  link_card_info?: Record<string, string>;
}

export interface QuestionAnswersResponse {
  data: AnswerDetail[];
  paging?: ZhihuPaging;
  read_count?: number;
}

export interface AnswerPublishOptions {
  answerId?: string | number;
  deltaTime?: number;
  tableOfContentsEnabled?: boolean;
}

export interface AnswerDraftSettings {
  can_reward: boolean;
  commercial_report_info: {
    is_report: boolean;
  };
  comment_permission: string;
  disclaimer_status: string;
  disclaimer_type: string;
  is_copyable: boolean;
  reshipment_settings: string;
  table_of_contents: {
    enabled: boolean;
  };
  table_of_contents_enabled: boolean;
  thank_inviter: string;
  thank_inviter_status: string;
}

/** Response returned by `POST /questions/{id}/draft`. */
export interface AnswerDraft {
  answer_type: string;
  attachment: Record<string, unknown> | null;
  content: string;
  created_time: number;
  draft_type: string;
  editable_content: string;
  excerpt: string;
  settings: AnswerDraftSettings;
  title: {
    enabled: boolean;
  };
  type: 'draft';
  updated_time: number;
  url: string;
}

interface AnswerDraftRequestSettings {
  can_reward: boolean;
  commercial_report_info: {
    is_report: boolean;
  };
  comment_permission: 'all';
  disclaimer_status: 'close';
  disclaimer_type: 'none';
  reshipment_settings: 'allowed';
  table_of_contents_enabled: boolean;
  tagline: string;
  thank_inviter: string;
  thank_inviter_status: 'close';
}

interface AnswerDraftRequest {
  content: string;
  delta_time: number;
  draft_type: 'normal';
  settings: AnswerDraftRequestSettings;
}

interface AnswerPublishRequest {
  action: 'answer';
  data: {
    appreciate: { can_reward: false; tagline: string };
    commentsPermission: Record<string, never>;
    commercialReportInfo: { isReport: 0 };
    contentsTables: { table_of_contents_enabled: boolean };
    creationStatement: {
      disclaimer_status: 'close';
      disclaimer_type: 'none';
    };
    draft:
      | { disabled: 1; isPublished: false }
      | {
          contentId: string;
          disabled: 1;
          isPublished: true;
        };
    extra_info: {
      include: string;
      pc_business_params: string;
      publisher: 'pc';
      question_id?: string;
    };
    hybrid: { html: string; textLength: number };
    hybridInfo: Record<string, never>;
    publish: { traceId: string };
    publishSwitch: { draft_type: 'normal' };
    reprint: Record<string, never>;
    thanksInvitation: {
      thank_inviter: string;
      thank_inviter_status: 'close';
    };
    toFollower: Record<string, never>;
  };
}

const ANSWER_PUBLISH_INCLUDE =
  'is_contain_ai_content,is_visible,paid_info,paid_info_content,has_column,admin_closed_comment,reward_info,annotation_action,annotation_detail,collapse_reason,is_normal,is_sticky,collapsed_by,suggest_edit,comment_count,thanks_count,favlists_count,can_comment,content,editable_content,voteup_count,reshipment_settings,comment_permission,created_time,updated_time,review_info,relevant_info,question,excerpt,attachment,content_source,is_labeled,endorsements,reaction_instruction,reaction,ip_info,relationship.is_authorized,voting,is_thanked,is_author,is_nothelp,is_favorited;author.vip_info,kvip_info,badge[*].topics;settings.table_of_content.enabled';

/**
 * 知乎把带点字段之后的内容都算进那个子对象，直到分号为止。回答自己的字段放在最前面，
 * 每个子对象单独一组；写在同一组里，后面的字段都取不到。
 */
const ANSWER_INCLUDE =
  'content,editable_content,paid_info,can_comment,excerpt,thanks_count,voteup_count,comment_count,visited_count,reaction,ip_info,segment_infos,endorsements,favlists_count;author.is_following;question.topics;relationship.is_favorited';

export const getAnswer = async (
  id: string | number,
  include?: string,
  options?: { signal?: AbortSignal },
): Promise<AnswerDetail> => {
  const res = await apiClient.get<AnswerDetail>(
    `/answers/${id}?include=${encodeURIComponent(include || ANSWER_INCLUDE)}`,
    { signal: options?.signal },
  );
  return res.data;
};

export const voteAnswer = async (
  id: string | number,
  type: 'up' | 'neutral' | 'down',
) => {
  const res = await apiClient.post<ZhihuVoteResponse>(`/answers/${id}/voters`, {
    type,
  });
  return res.data;
};

export async function saveAnswerDraft(
  questionId: string | number,
  html: string,
  options: AnswerPublishOptions = {},
): Promise<AnswerDraft> {
  const tableOfContentsEnabled = options.tableOfContentsEnabled ?? false;
  const payload: AnswerDraftRequest = {
    content: html,
    draft_type: 'normal',
    delta_time: options.deltaTime ?? 0,
    settings: {
      reshipment_settings: 'allowed',
      comment_permission: 'all',
      can_reward: false,
      tagline: '',
      disclaimer_status: 'close',
      disclaimer_type: 'none',
      commercial_report_info: { is_report: false },
      table_of_contents_enabled: tableOfContentsEnabled,
      thank_inviter_status: 'close',
      thank_inviter: '',
    },
  };
  const response = await apiClient.post<AnswerDraft>(
    `/questions/${encodeURIComponent(String(questionId))}/draft`,
    payload,
    {
      headers: {
        Origin: 'https://www.zhihu.com',
        Referer: options.answerId
          ? `https://www.zhihu.com/question/${questionId}/answer/${options.answerId}`
          : `https://www.zhihu.com/question/${questionId}/answer`,
      },
    },
  );
  return response.data;
}

export async function publishAnswer(
  questionId: string | number,
  html: string,
  options: AnswerPublishOptions = {},
): Promise<PublishedContentResult> {
  const tableOfContentsEnabled = options.tableOfContentsEnabled ?? false;
  const isPublished = options.answerId !== undefined;
  const questionIdString = String(questionId);
  const businessParams = JSON.stringify({
    is_paid_column: false,
    reward_setting: { can_reward: false, tagline: '' },
    disclaimer_status: 'close',
    disclaimer_type: 'none',
    commercial_report_info: { is_report: false },
    commercial_zhitask_bind_info: null,
    is_report: false,
    push_activity: true,
    table_of_contents_enabled: tableOfContentsEnabled,
    thank_inviter_status: 'close',
    thank_inviter: '',
  });
  const payload: AnswerPublishRequest = {
    action: 'answer',
    data: {
      publish: { traceId: createPublishingTraceId() },
      hybridInfo: {},
      draft: isPublished
        ? {
            contentId: String(options.answerId),
            isPublished: true,
            disabled: 1,
          }
        : { isPublished: false, disabled: 1 },
      extra_info: {
        question_id: questionIdString,
        publisher: 'pc',
        include: ANSWER_PUBLISH_INCLUDE,
        pc_business_params: businessParams,
      },
      hybrid: {
        html,
        textLength: getPublishingTextLength(html),
      },
      reprint: {},
      commentsPermission: {},
      appreciate: { can_reward: false, tagline: '' },
      publishSwitch: { draft_type: 'normal' },
      creationStatement: {
        disclaimer_status: 'close',
        disclaimer_type: 'none',
      },
      commercialReportInfo: { isReport: 0 },
      toFollower: {},
      contentsTables: {
        table_of_contents_enabled: tableOfContentsEnabled,
      },
      thanksInvitation: { thank_inviter_status: 'close', thank_inviter: '' },
    },
  };
  const res = await apiClient.post<PublishedContentApiResponse>(
    '/content/publish',
    payload,
  );
  return parsePublishedContentResult(res.data);
}

export const createAnswer = async (
  questionId: string | number,
  html: string,
  options: AnswerPublishOptions = {},
): Promise<PublishedContentResult> => {
  await saveAnswerDraft(questionId, html, options);
  return publishAnswer(questionId, html, options);
};

export const updateAnswer = async (
  questionId: string | number,
  answerId: string | number,
  html: string,
  options: Omit<AnswerPublishOptions, 'answerId'> = {},
): Promise<PublishedContentResult> =>
  createAnswer(questionId, html, { ...options, answerId });

export const deleteAnswer = async (id: string | number) => {
  const res = await apiClient.delete<{ success?: boolean; message?: string }>(
    `/answers/${id}`,
  );
  return res.data;
};

export type AnswerSegmentIds = string | readonly string[];

export interface AnswerSegmentReactionResult extends ZhihuActionResponse {
  /** A like may replace the master ID with the current user's reaction IDs. */
  readonly segmentIds?: readonly string[];
}

function segmentIdList(value: AnswerSegmentIds): string[] {
  const values = typeof value === 'string' ? [value] : Array.from(value);
  const result: string[] = [];
  for (const entry of values) {
    if (typeof entry !== 'string') throw new Error('段落缺少有效的 seg_id');
    for (const rawId of entry.split(',')) {
      const id = rawId.trim();
      if (!/^[A-Za-z0-9_-]+$/.test(id))
        throw new Error('段落缺少有效的 seg_id');
      if (!result.includes(id)) result.push(id);
    }
  }
  if (!result.length) throw new Error('段落缺少有效的 seg_id');
  return result;
}

function parseSegmentReactionResult(
  value: unknown,
): AnswerSegmentReactionResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const response = value as Record<string, unknown>;
  const result: AnswerSegmentReactionResult = {
    ...(typeof response.status === 'number' &&
      Number.isSafeInteger(response.status) && { status: response.status }),
    ...(typeof response.message === 'string' && { message: response.message }),
    ...(typeof response.success === 'boolean' && { success: response.success }),
  };
  const payload = response.payload;
  const rawId =
    response.seg_id ??
    (payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>).segId
      : undefined);
  const ids =
    typeof rawId === 'string'
      ? rawId
      : typeof rawId === 'number' && Number.isSafeInteger(rawId) && rawId > 0
        ? String(rawId)
        : undefined;
  if (!ids) return result;
  try {
    return { ...result, segmentIds: segmentIdList(ids) };
  } catch {
    return result;
  }
}

export const reactAnswerSegment = async (
  answerId: string | number,
  segIds: AnswerSegmentIds,
  content: string,
  paragraphId: string,
  startOffset: number,
  endOffset: number,
): Promise<AnswerSegmentReactionResult> => {
  const payload = {
    seg_id: segmentIdList(segIds).join(','),
    content: content,
    position: {
      start: { paragraph_id: paragraphId, offset: startOffset },
      end: { paragraph_id: paragraphId, offset: endOffset },
    },
  };
  const res = await apiClient.post<unknown>(
    `/reaction/answers/${encodeURIComponent(String(answerId))}/segment_reaction`,
    payload,
  );
  return parseSegmentReactionResult(res.data);
};

export const createSegmentReaction = async (
  answerId: string | number,
  content: string,
  startParagraphId: string,
  startOffset: number,
  endParagraphId: string,
  endOffset: number,
) => {
  const payload = {
    content,
    position: {
      start: { paragraph_id: startParagraphId, offset: startOffset },
      end: { paragraph_id: endParagraphId, offset: endOffset },
    },
  };
  const res = await apiClient.post<ZhihuActionResponse>(
    `/reaction/answers/${answerId}/segment_reaction`,
    payload,
  );
  return res.data;
};

export const unreactAnswerSegment = async (
  answerId: string | number,
  segIds: AnswerSegmentIds,
): Promise<AnswerSegmentReactionResult> => {
  // 根据抓包，这里 body 是 seg_ids 且为字符串
  const res = await apiClient.delete<unknown>(
    `/reaction/answers/${encodeURIComponent(String(answerId))}/segment_reaction`,
    {
      data: { seg_ids: segmentIdList(segIds).join(',') },
    },
  );
  return parseSegmentReactionResult(res.data);
};

type SegmentCommentAuthor = CommentAuthor | Partial<CommentMember>;

interface SegmentComment
  extends Omit<
    Partial<CommentItem>,
    'author' | 'child_comments' | 'child_comment_count' | 'type'
  > {
  author?: SegmentCommentAuthor;
  child_comment_count?: number;
  child_comments?: SegmentComment[];
  type?: 'comment';
}

interface SegmentCommentsApiResponse {
  counts?: { total_counts?: unknown };
  data?: SegmentComment[];
  paging?: CommentPaging;
}

export interface SegmentCommentsResponse {
  counts?: { total_counts?: number };
  data?: CommentItem[];
  paging?: CommentPaging;
}

function normalizeSegmentAuthor(author?: SegmentCommentAuthor): CommentAuthor {
  const member = author && 'member' in author ? author.member : author;
  return {
    role: author && 'member' in author ? author.role : undefined,
    member: {
      ...member,
      id: String(member?.id ?? ''),
      url_token: member?.url_token ?? '',
      name: member?.name ?? '',
      avatar_url: member?.avatar_url ?? '',
    },
  };
}

function normalizeSegmentComment(comment: SegmentComment): CommentItem {
  const {
    author,
    child_comments: childComments,
    child_comment_count: childCommentCount,
    type: _type,
    ...fields
  } = comment;
  return {
    ...fields,
    id: comment.id ?? '',
    type: 'comment',
    content: comment.content ?? '',
    created_time: comment.created_time ?? 0,
    author: normalizeSegmentAuthor(author),
    child_comment_count: childCommentCount ?? 0,
    child_comments: childComments?.map(normalizeSegmentComment) ?? [],
  };
}

async function fetchSegmentComments(
  answerId: string | number,
  segmentId: string,
  limit: number,
  offset: string,
): Promise<SegmentCommentsApiResponse> {
  const res = await apiClient.get<SegmentCommentsApiResponse>(
    `/comment_v5/answers/${answerId}/segment/root_comment?segment_id=${segmentId}&order_by=score&limit=${limit}&offset=${offset}`,
  );
  return res.data;
}

export const getSegmentComments = async (
  answerId: string | number,
  segmentId: string,
  limit = 20,
  offset = '',
): Promise<SegmentCommentsResponse> => {
  const response = await fetchSegmentComments(
    answerId,
    segmentId,
    limit,
    offset,
  );
  const data = response.data?.map((comment) => {
    const normalized = normalizeSegmentComment(comment);
    if (!normalized.relationship && normalized.liked !== undefined) {
      normalized.relationship = { voting: normalized.liked ? 1 : 0 };
    }
    if (
      normalized.vote_count === undefined &&
      normalized.like_count !== undefined
    ) {
      normalized.vote_count = normalized.like_count;
    }
    return normalized;
  });
  return {
    ...(isSegmentCommentCount(response.counts?.total_counts)
      ? { counts: { total_counts: response.counts.total_counts } }
      : {}),
    data,
    paging: response.paging,
  };
};

function isSegmentCommentCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export async function getSegmentCommentCount(
  answerId: string | number,
  segmentId: string,
): Promise<number | undefined> {
  const { counts, paging } = await fetchSegmentComments(
    answerId,
    segmentId,
    1,
    '',
  );
  if (isSegmentCommentCount(counts?.total_counts)) return counts.total_counts;
  return isSegmentCommentCount(paging?.totals) ? paging.totals : undefined;
}
