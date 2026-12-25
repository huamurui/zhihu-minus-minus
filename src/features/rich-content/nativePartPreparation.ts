import { isLongImage, LONG_IMAGE_CROP_ASPECT } from '@/utils/imageDecode';
import {
  compileZhihuDocumentCursor,
  type RichTextCompilationOptions,
} from './compileRichText';
import type { ZhihuBlock, ZhihuDocument } from './document';
import { walkZhihuDocument } from './documentTraversal';
import {
  RICH_CONTENT_PARAGRAPH_SPACING,
  RICH_CONTENT_UNKNOWN_IMAGE_HEIGHT,
} from './presentation';
import type { RichTextFlow, RichTextPart } from './richText';

const FIRST_BATCH_SIZE = 3;
const NEXT_BATCH_SIZE = 6;
const IDLE_BATCH_SIZE = 12;
const FRAME_WORK_MS = 4;
/** How much of a long text a page shows while it slides in, in screens. */
const OPENING_SCREENS = 1.5;

export interface NativePartBatch {
  readonly groups: readonly (readonly RichTextPart[])[];
  readonly count: number;
  readonly done: boolean;
  /** The last part is only the start of its flow; the next batch replaces it. */
  readonly partial?: true;
}

const EMPTY_BATCH: NativePartBatch = { groups: [], count: 0, done: false };
// Fixed boundaries preserve mounted views when a metadata refresh recompiles the prefix.
const GROUP_SIZE = 12;

// The compiler folds list and quote prose, including text-only footnotes,
// into the surrounding selectable flow. Only a standalone block ends it.
function hasStandaloneBlock(block: ZhihuBlock): boolean {
  switch (block.type) {
    case 'paragraph':
    case 'heading':
      return false;
    case 'quote':
      return block.blocks.some(hasStandaloneBlock);
    case 'list':
      return block.items.some((item) => item.blocks.some(hasStandaloneBlock));
    default:
      return true;
  }
}

export function shouldPrepareNativePartsProgressively(
  document: ZhihuDocument,
  sourceLength: number,
): boolean {
  if (document.blocks.length < 12 && sourceLength < 6000) return false;
  return (
    document.blocks.some(hasStandaloneBlock) ||
    !!document.footnotes?.some((note) => note.blocks.some(hasStandaloneBlock))
  );
}

function withoutPartial(batch: NativePartBatch): NativePartBatch {
  if (!batch.partial) return batch;
  const groups = [...batch.groups];
  const last = groups.pop()?.slice(0, -1);
  if (last?.length) groups.push(last);
  return { groups, count: batch.count - 1, done: false };
}

function append(
  previous: NativePartBatch,
  added: RichTextPart[],
  done: boolean,
): NativePartBatch {
  if (!added.length) return { ...previous, done };
  const groups = [...previous.groups];
  const last = groups.at(-1);
  let offset = 0;
  if (last && last.length < GROUP_SIZE) {
    offset = Math.min(added.length, GROUP_SIZE - last.length);
    groups[groups.length - 1] = [...last, ...added.slice(0, offset)];
  }
  for (; offset < added.length; offset += GROUP_SIZE) {
    groups.push(added.slice(offset, offset + GROUP_SIZE));
  }
  return { groups, count: previous.count + added.length, done };
}

interface ViewportEstimate {
  width: number;
  height: number;
  fontScale: number;
}

function estimatedHeight(
  part: RichTextPart,
  options: Pick<RichTextCompilationOptions, 'fontSize' | 'lineHeight'>,
  viewport: ViewportEstimate,
) {
  const line = options.lineHeight * viewport.fontScale;
  if (part.type === 'flow') {
    const columns = Math.max(
      1,
      viewport.width / (options.fontSize * viewport.fontScale),
    );
    return (
      Math.max(
        part.flow.paragraphs.length,
        Math.ceil(part.flow.text.length / columns),
      ) * line
    );
  }
  const block = part.block;
  if (block.type === 'image' && block.role !== 'avatar') {
    const { width, height } = block.resource;
    if (!width || !height) return RICH_CONTENT_UNKNOWN_IMAGE_HEIGHT;
    const displayWidth =
      block.layout === 'small'
        ? Math.min(width, viewport.width)
        : viewport.width;
    return (displayWidth * height) / width;
  }
  return block.type === 'video' ? (viewport.width * 9) / 16 : line;
}

/** Lines a paragraph takes, `columns` being how many CJK characters fit. */
function estimatedLines(
  text: string,
  start: number,
  end: number,
  columns: number,
): number {
  let lines = 1;
  let used = 0;
  // The break that ends the paragraph does not start another line.
  const last = text.charCodeAt(end - 1) === 0x0a ? end - 1 : end;
  for (let index = start; index < last; index++) {
    const code = text.charCodeAt(index);
    if (code === 0x0a) {
      lines++;
      used = 0;
      continue;
    }
    // Latin letters, digits and spaces take about half the width.
    const advance = code < 0x2e80 ? 0.5 : 1;
    if (used > 0 && used + advance > columns) {
      lines++;
      used = 0;
    }
    used += advance;
  }
  return lines;
}

/** Space below an image, a code block or a table. */
const BLOCK_MARGINS = RICH_CONTENT_PARAGRAPH_SPACING;
/** Padding of a code block, and of one table row. */
const CODE_PADDING = 24;
const TABLE_ROW_PADDING = 16;
/** A link card: its title and type lines, its padding, and its cover. */
const LINK_CARD_TEXT = 42;
const LINK_CARD_PADDING = 22;
const LINK_CARD_COVER = 129;
/** One title line under a video, with the space above it. */
const VIDEO_TITLE = 24;

interface ImagePresentation {
  /** Very long images show only their top. Offline copies are always whole. */
  cropsLongImages: boolean;
  /** Images load on tap, and link cards leave out their cover. */
  manualImages: boolean;
}

function placeholderBlockHeight(
  part: Extract<RichTextPart, { type: 'block' }>,
  options: Pick<RichTextCompilationOptions, 'fontSize' | 'lineHeight'>,
  viewport: ViewportEstimate,
  images: ImagePresentation,
): number {
  const line = options.lineHeight * viewport.fontScale;
  const { block } = part;
  switch (block.type) {
    case 'image': {
      const { width, height, offlineUri } = block.resource;
      const image =
        images.cropsLongImages &&
        !offlineUri &&
        block.layout !== 'small' &&
        isLongImage(width, height)
          ? viewport.width * LONG_IMAGE_CROP_ASPECT
          : estimatedHeight(part, options, viewport);
      return image + BLOCK_MARGINS + (block.caption?.length ? line : 0);
    }
    case 'code':
      return (
        block.text.split('\n').length * line + CODE_PADDING + BLOCK_MARGINS
      );
    case 'table': {
      const rows =
        (block.head?.length ?? 0) +
        block.body.length +
        (block.foot?.length ?? 0);
      return rows * (line + TABLE_ROW_PADDING) + BLOCK_MARGINS;
    }
    case 'linkCard':
      return (
        LINK_CARD_TEXT * viewport.fontScale +
        LINK_CARD_PADDING +
        (block.image && !images.manualImages ? LINK_CARD_COVER : 0) +
        BLOCK_MARGINS
      );
    case 'video':
      return (
        estimatedHeight(part, options, viewport) +
        (block.title ? VIDEO_TITLE * viewport.fontScale : 0) +
        BLOCK_MARGINS
      );
    default:
      return estimatedHeight(part, options, viewport);
  }
}

/** About how tall these paragraphs of a flow will be. */
function estimateTextHeight(
  { text, paragraphs }: Pick<RichTextFlow, 'text' | 'paragraphs'>,
  options: Pick<RichTextCompilationOptions, 'fontSize' | 'lineHeight'>,
  viewport: ViewportEstimate,
): number {
  let total = 0;
  for (const paragraph of paragraphs) {
    const fontSize =
      (paragraph.fontSize ?? options.fontSize) * viewport.fontScale;
    const width = Math.max(fontSize, viewport.width - (paragraph.indent ?? 0));
    const lines = estimatedLines(
      text,
      paragraph.start,
      paragraph.end,
      width / fontSize,
    );
    total +=
      lines *
        (paragraph.lineHeight ?? options.lineHeight) *
        viewport.fontScale +
      (paragraph.marginTop ?? 0) +
      (paragraph.marginBottom ?? 0);
  }
  return total;
}

/**
 * About how tall these parts will be, for the stand-in shown until they are
 * measured. A list keeps its place only if the two are close to each other.
 */
export function estimatePartsHeight(
  parts: readonly RichTextPart[],
  options: Pick<RichTextCompilationOptions, 'fontSize' | 'lineHeight'>,
  viewport: ViewportEstimate,
  images: ImagePresentation,
): number {
  let total = 0;
  for (const part of parts) {
    if (part.type === 'block') {
      total += placeholderBlockHeight(part, options, viewport, images);
      continue;
    }
    total += estimateTextHeight(part.flow, options, viewport);
  }
  return total;
}

/** Tells when the paragraphs of a growing flow fill the screen and a bit more. */
function openingGauge(
  options: Pick<RichTextCompilationOptions, 'fontSize' | 'lineHeight'>,
  viewport: ViewportEstimate,
) {
  let start: string | undefined;
  let counted = 0;
  let height = 0;
  return (flow: Pick<RichTextFlow, 'text' | 'paragraphs'>) => {
    // A block in between ends the flow, and the next one starts over.
    if (flow.paragraphs[0]?.nodeId !== start) counted = height = 0;
    start = flow.paragraphs[0]?.nodeId;
    height += estimateTextHeight(
      { text: flow.text, paragraphs: flow.paragraphs.slice(counted) },
      options,
      viewport,
    );
    counted = flow.paragraphs.length;
    return height >= viewport.height * OPENING_SCREENS;
  };
}

/** Local attachments keep their public identity in the document and gallery. */
function offlineAttachmentUris(document: ZhihuDocument) {
  const uris = new Map<string, string>();
  for (const node of walkZhihuDocument(document)) {
    const resource =
      node.type === 'inlineImage'
        ? node.resource
        : node.type === 'inlineFormula'
          ? node.formula.image
          : undefined;
    if (resource?.offlineUri) uris.set(node.id, resource.offlineUri);
  }
  return uris;
}

function resolveLocalPart(
  part: RichTextPart,
  localUris: ReadonlyMap<string, string> | undefined,
): RichTextPart {
  if (part.type !== 'flow' || !localUris?.size || !part.flow.attachments.length)
    return part;
  return {
    ...part,
    flow: {
      ...part.flow,
      attachments: part.flow.attachments.map((attachment) => {
        const uri = localUris.get(attachment.nodeId);
        return uri ? { ...attachment, url: uri } : attachment;
      }),
    },
  };
}

export function prepareNativeParts(
  document: ZhihuDocument,
  options: RichTextCompilationOptions,
  /** 'leading' stages any body, starting with its first part alone. */
  gradual: boolean | 'leading',
  previouslyMounted: number,
  resolveLocalUris: boolean,
  viewport: ViewportEstimate,
  /**
   * The page is still sliding in. A long text then starts with the paragraphs
   * on screen, because laying out and drawing all of it would delay the slide.
   */
  opening = false,
) {
  let previewing = opening && !previouslyMounted;
  const fillsOpening = openingGauge(options, viewport);
  const iterator = compileZhihuDocumentCursor(document, {
    ...options,
    shouldPreviewFlow: (flow) => previewing && fillsOpening(flow),
  });
  const localUris = resolveLocalUris
    ? offlineAttachmentUris(document)
    : undefined;

  function read(
    previous: NativePartBatch,
    maxNewParts: number,
    budget?: { until: number } | { viewport: ViewportEstimate },
  ): NativePartBatch {
    const kept = withoutPartial(previous);
    const added: RichTextPart[] = [];
    let estimated = 0;
    while (added.length < maxNewParts) {
      const item = iterator.next();
      if (item.value) added.push(resolveLocalPart(item.value, localUris));
      if (item.done) return append(kept, added, true);
      if (item.value.type === 'flow' && item.value.partial)
        return { ...append(kept, added, false), partial: true };
      if (budget && 'until' in budget && performance.now() >= budget.until)
        break;
      if (budget && 'viewport' in budget) {
        estimated += estimatedHeight(item.value, options, budget.viewport);
        if (estimated >= budget.viewport.height) break;
      }
    }
    return append(kept, added, false);
  }

  const first = read(
    EMPTY_BATCH,
    gradual
      ? previouslyMounted || (gradual === 'leading' ? 1 : FIRST_BATCH_SIZE)
      : Infinity,
    gradual && !previouslyMounted ? { viewport } : undefined,
  );
  previewing = false;
  let prepared = first;
  return {
    first,
    next(previous: NativePartBatch, allowLargerBatch = false) {
      // A frame can retry the same committed prefix before React publishes its tail.
      if (previous === prepared && !prepared.done) {
        prepared = read(
          previous,
          allowLargerBatch ? IDLE_BATCH_SIZE : NEXT_BATCH_SIZE,
          {
            until: performance.now() + FRAME_WORK_MS,
          },
        );
      }
      return prepared;
    },
  };
}
