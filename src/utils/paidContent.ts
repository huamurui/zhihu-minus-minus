interface PaidFields {
  comment_permission?: unknown;
  answer_type?: unknown;
  paid_info?: unknown;
  content_need_truncated?: unknown;
  content?: unknown;
}

/**
 * 接口返回的试读正文以这句话结尾，后面最多还有一个「App 内查看」的链接。
 * 没有付费字段时也能识别；只看结尾，正文里引用这句话的不算。
 */
const PREVIEW_ENDING =
  /该付费内容的完整版仅支持在\s*App\s*中查看[。.\s]*(?:App\s*内查看)?\s*$/;

function endsAsPreview(content: string): boolean {
  return PREVIEW_ENDING.test(content.slice(-1500).replace(/<[^>]*>/g, ''));
}

/**
 * 关注流给每条普通回答也附一个 `paid_info`，只是各项都为空：
 * `{ type: '', content: '', has_purchased: false }`。这种不算付费。
 */
export function hasPaidInfo(info: unknown): boolean {
  if (info == null) return false;
  const { type, content } = info as { type?: unknown; content?: unknown };
  return !(type === '' && content === '');
}

/**
 * 付费内容，包括盐选、付费专栏和电子书。
 * 列表里最可靠的是 `comment_permission: 'paid'`：有一类付费回答的 `answer_type` 是
 * `<UNSET>`，也不带 `paid_info`，只有这个字段能认出来。
 * `answer_type` 在列表里是 `PAID`，在详情里是 `paid` 或 `paid_knowledge`。
 */
export function isPaidContent(target: PaidFields | null | undefined): boolean {
  if (!target) return false;
  return (
    target.comment_permission === 'paid' ||
    hasPaidInfo(target.paid_info) ||
    (typeof target.answer_type === 'string' &&
      /^paid(_|$)/i.test(target.answer_type))
  );
}

/** 付费内容，而且拿到的只是试读部分。买过的人能看到全文，不算在内。 */
export function isPaidPreview(target: PaidFields | null | undefined): boolean {
  if (!target) return false;
  if (typeof target.content === 'string' && endsAsPreview(target.content))
    return true;
  if (!isPaidContent(target)) return false;
  const paidInfo = target.paid_info as { has_purchased?: unknown } | null;
  return (
    target.content_need_truncated === true || paidInfo?.has_purchased === false
  );
}
