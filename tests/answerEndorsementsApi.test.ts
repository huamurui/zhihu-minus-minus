import { AxiosHeaders, type AxiosResponse } from 'axios';
import apiClient from '../src/api/client';
import { getAnswer } from '../src/api/zhihu/answer';
import {
  type AnswerEndorsement,
  normalizeAnswerEndorsements,
} from '../src/api/zhihu/endorsements';
import pigFixture from '../src/features/rich-content/fixtures/cases/pig.json';
import columnFixture from '../src/features/rich-content/fixtures/cases/question-feed-card-formula-table-001.json';

jest.mock('../src/api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

const get = jest.mocked(apiClient.get);
const invitation = {
  action_url: 'https://www.zhihu.com/people/redacted-person-token-003',
  elements: [
    { type: 'IMAGE', image_key: 'zhicon_icon_24_crab_fill' },
    { type: 'TEXT', content: '谢邀 @脱敏用户003' },
  ],
  za: { block_text: 'ThanksForInvitingLabel' },
};

function response(data: unknown): AxiosResponse<unknown> {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config: { headers: new AxiosHeaders() },
  };
}

function labelTexts(endorsement: AnswerEndorsement): string[] {
  return endorsement.elements.flatMap((element) =>
    element.type === 'TEXT' ? [element.content] : [],
  );
}

beforeEach(() => get.mockReset());

test('normalizes invitation label text, symbolic icon metadata and the safe member route', () => {
  const [label] = normalizeAnswerEndorsements([invitation]);
  expect(label).toMatchObject({
    actionPath: '/user/redacted-person-token-003',
    elements: [
      { type: 'IMAGE', image_key: 'zhicon_icon_24_crab_fill' },
      { type: 'TEXT', content: '谢邀 @脱敏用户003' },
    ],
  });
  expect(label).not.toHaveProperty('za');
});

test('reads only the existing daily and column endorsement fixture metadata', () => {
  const labels = normalizeAnswerEndorsements(pigFixture.target.endorsements);
  expect(labels).toHaveLength(2);
  expect(labelTexts(labels[0])).toEqual(['知乎日报收录']);
  expect(labels[0].actionPath).toBeUndefined();
  expect(labels[1].actionPath).toMatch(/^\/column\/c_\d+$/);
  const columnLabels = normalizeAnswerEndorsements(
    columnFixture.target.endorsements,
  );
  expect(columnLabels).toHaveLength(1);
  expect(labelTexts(columnLabels[0])).toEqual([
    expect.stringContaining('收录于 · '),
  ]);
  expect(columnLabels[0].actionPath).toMatch(/^\/column\/c_\d+$/);
});

test('preserves repeated text and image elements with distinct semantic occurrence keys', () => {
  const image = { type: 'IMAGE', image_key: 'zhicon_icon_16_arrow_right' };
  const text = { type: 'TEXT', content: '重复内容' };
  const [label] = normalizeAnswerEndorsements([
    { elements: [text, image, text, image] },
  ]);
  expect(labelTexts(label)).toEqual(['重复内容', '重复内容']);
  expect(label.elements.map((element) => element.type)).toEqual([
    'TEXT',
    'IMAGE',
    'TEXT',
    'IMAGE',
  ]);
  expect(new Set(label.elements.map((element) => element.key)).size).toBe(4);
});

test('leaves unsafe or unsupported actions as readable noninteractive labels', () => {
  const labels = normalizeAnswerEndorsements([
    { elements: [] },
    { ...invitation, action_url: 'javascript:alert(1)' },
  ]);
  expect(labels).toHaveLength(1);
  expect(labelTexts(labels[0])).toEqual(['谢邀 @脱敏用户003']);
  expect(labels[0].actionPath).toBeUndefined();
});

test('requests endorsements by default and keeps the raw answer label payload compatible', async () => {
  const answer = { id: '42', endorsements: [invitation] };
  get.mockResolvedValue(response(answer));
  expect(await getAnswer('42')).toBe(answer);
  expect(requestedFields().get('')).toContain('endorsements');
});

/**
 * Zhihu reads every field after a dotted one as part of that same object, until
 * the next semicolon. Fields of the answer itself are listed under `''`.
 */
function requestedFields(): Map<string, string[]> {
  const path = get.mock.calls[0]?.[0];
  const url = new URL(String(path), 'https://www.zhihu.com');
  const fields = new Map<string, string[]>();
  for (const group of url.searchParams.get('include')?.split(';') ?? []) {
    let owner = '';
    for (const field of group.split(',')) {
      const dot = field.lastIndexOf('.');
      if (dot > 0) owner = field.slice(0, dot);
      fields.set(owner, [...(fields.get(owner) ?? []), field.slice(dot + 1)]);
    }
  }
  return fields;
}

test('asks whether the author is followed, so following survives the reload after it', async () => {
  get.mockResolvedValue(response({ id: '42' }));
  await getAnswer('42');
  const fields = requestedFields();
  expect(fields.get('author')).toEqual(['is_following']);
  expect(fields.get('relationship')).toEqual(['is_favorited']);
  expect(fields.get('question')).toEqual(['topics']);
  expect(fields.get('')).toEqual(
    expect.arrayContaining([
      'content',
      'reaction',
      'segment_infos',
      'favlists_count',
    ]),
  );
});
