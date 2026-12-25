import { Parser } from 'htmlparser2';
import { RE2JS } from 're2js';
import type {
  ZhihuStructuredContent,
  ZhihuStructuredContentSegment,
} from '@/types/zhihu';

interface FilterBodySegment {
  type?: string;
  content?: string;
  own_text?: string;
  url?: string;
}

export interface FilterRegexSource {
  content?: string | readonly FilterBodySegment[];
  contentNeedTruncated?: boolean;
  snippetHtml?: string;
  structuredContent?: ZhihuStructuredContent;
}

export function getStructuredTextPayloads(
  segment: ZhihuStructuredContentSegment,
) {
  switch (segment.type) {
    case 'paragraph':
      return [segment.paragraph];
    case 'heading':
      return [segment.heading];
    case 'list_node':
      return segment.list_node.items;
    default:
      return [];
  }
}

/** Mobile resource budgets; oversized sources/bodies are rejected, never sliced. */
export const FEED_REGEX_LIMITS = {
  patterns: 20,
  patternLength: 256,
  inputLength: 16_384,
  programSize: 4096,
  htmlLength: 262_144,
  textLength: 65_536,
  segments: 2048,
} as const;

/** Compile bounded RE2 rules without native RegExp fallback. */
function compilePattern(pattern: string): RE2JS | null {
  if (
    pattern.length === 0 ||
    pattern.length > FEED_REGEX_LIMITS.patternLength
  ) {
    return null;
  }
  try {
    // Unicode code points are intrinsic to RE2; DOTALL includes paragraph breaks.
    const expression = RE2JS.compile(pattern, RE2JS.DOTALL);
    return expression.programSize() <= FEED_REGEX_LIMITS.programSize
      ? expression
      : null;
  } catch {
    return null;
  }
}

/** Accept bounded, unique, nonempty RE2 sources from persisted settings. */
export function normalizeFeedRegexPatterns(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const patterns = new Set<string>();
  for (const entry of value) {
    if (patterns.size === FEED_REGEX_LIMITS.patterns) break;
    if (typeof entry !== 'string') continue;
    const pattern = entry.trim();
    if (!patterns.has(pattern) && compilePattern(pattern))
      patterns.add(pattern);
  }
  return Array.from(patterns);
}

/** Errors use original editor line numbers; unsupported/oversized rules cannot save. */
export function parseFeedRegexInput(input: string): {
  patterns: string[];
  invalidLines: number[];
} {
  if (input.length > FEED_REGEX_LIMITS.inputLength) {
    return { patterns: [], invalidLines: [1] };
  }
  const patterns = new Set<string>();
  const invalidLines: number[] = [];
  input.split(/\r?\n/).forEach((line, index) => {
    const pattern = line.trim();
    if (!pattern || patterns.has(pattern)) return;
    if (patterns.size < FEED_REGEX_LIMITS.patterns && compilePattern(pattern)) {
      patterns.add(pattern);
    } else {
      invalidLines.push(index + 1);
    }
  });
  return { patterns: Array.from(patterns), invalidLines };
}

const BLOCK_TAGS = new Set([
  'p',
  'div',
  'blockquote',
  'li',
  'ul',
  'ol',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'pre',
  'tr',
]);
const IGNORED_TAGS = new Set(['script', 'style', 'noscript']);

/** Read visible text without markup or attribute values, decoding HTML entities. */
export function htmlToFilterText(html: string): string {
  const parts: string[] = [];
  let hiddenDepth = 0;
  const hiddenStack: boolean[] = [];
  const parser = new Parser(
    {
      onopentag(name, attributes) {
        const hidden =
          IGNORED_TAGS.has(name) ||
          'hidden' in attributes ||
          attributes['aria-hidden'] === 'true';
        hiddenStack.push(hidden);
        if (hidden) hiddenDepth += 1;
        if (hiddenDepth === 0 && (name === 'br' || BLOCK_TAGS.has(name))) {
          parts.push('\n');
        }
      },
      ontext(text) {
        if (hiddenDepth === 0) parts.push(text);
      },
      onclosetag(name) {
        if (hiddenStack.pop()) hiddenDepth -= 1;
        if (hiddenDepth === 0 && BLOCK_TAGS.has(name)) parts.push('\n');
      },
    },
    { decodeEntities: true },
  );
  parser.end(html);
  return parts
    .join('')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n+/g, '\n')
    .trim();
}

const compiledPatterns = new WeakMap<
  readonly string[],
  readonly RE2JS[] | null
>();
const bodyTexts = new WeakMap<FilterRegexSource, string>();

/** 缓存有长度限制的正文纯文本，保留段落边界。 */
function getBodyText(item: FilterRegexSource): string {
  const cached = bodyTexts.get(item);
  if (cached !== undefined) return cached;
  const { content, structuredContent, snippetHtml } = item;
  const bounded = (text: string) =>
    text.length <= FEED_REGEX_LIMITS.textLength ? text : '';
  let text: string;
  if (structuredContent) {
    const { segments } = structuredContent;
    text =
      segments.length <= FEED_REGEX_LIMITS.segments
        ? joinBounded(
            segments.flatMap((segment) =>
              getStructuredTextPayloads(segment).map((payload) => payload.text),
            ),
            FEED_REGEX_LIMITS.textLength,
          ).trim()
        : '';
  } else {
    const html =
      typeof content === 'string' && content
        ? content
        : Array.isArray(content)
          ? content.length <= FEED_REGEX_LIMITS.segments
            ? joinBounded(
                content.flatMap((segment) =>
                  segment.type === 'text'
                    ? [segment.content || segment.own_text || '']
                    : [],
                ),
                FEED_REGEX_LIMITS.htmlLength,
              )
            : ''
          : (snippetHtml ?? '');
    text =
      html.length <= FEED_REGEX_LIMITS.htmlLength ? htmlToFilterText(html) : '';
  }
  text = bounded(text);
  bodyTexts.set(item, text);
  return text;
}

function joinBounded(parts: string[], maxLength: number): string {
  let length = Math.max(parts.length - 1, 0);
  for (const part of parts) {
    length += part.length;
    if (length > maxLength) return '';
  }
  return parts.join('\n');
}

/** Cache compiled rules by their immutable settings array, stopping at the rule cap. */
function compilePatterns(patterns: readonly string[]): readonly RE2JS[] | null {
  const sources = new Set<string>();
  const expressions: RE2JS[] = [];
  for (const entry of patterns) {
    if (expressions.length === FEED_REGEX_LIMITS.patterns) break;
    if (typeof entry !== 'string') continue;
    const source = entry.trim();
    if (sources.has(source)) continue;
    const expression = compilePattern(source);
    if (!expression) continue;
    sources.add(source);
    expressions.push(expression);
  }
  return expressions.length > 0 ? expressions : null;
}

/** 使用有界的 RE2 匹配正文纯文本。 */
export function matchesFeedRegex(
  item: FilterRegexSource,
  patterns: readonly string[],
): boolean {
  if (
    !Array.isArray(patterns) ||
    patterns.length === 0 ||
    item.contentNeedTruncated === true
  ) {
    return false;
  }
  let expressions = compiledPatterns.get(patterns);
  if (expressions === undefined) {
    expressions = compilePatterns(patterns);
    compiledPatterns.set(patterns, expressions);
  }
  if (expressions === null) return false;
  const text = getBodyText(item);
  // find() requests match boundaries, bypassing RE2JS 2.9.0's DFA Unicode
  // transition cache. Its one-pass/NFA or memoized bit-state paths avoid
  // exponential backtracking; test() and RE2Set.match() use that DFA cache.
  return (
    text.length > 0 &&
    expressions.some((expression) => expression.matcher(text).find())
  );
}
