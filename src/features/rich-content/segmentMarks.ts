import type { ZhihuSegmentMark } from '@/types/zhihu';

type ResolvedMark = ZhihuSegmentMark & { hasPersonalMark?: true };

/** After liking, the API can return a separate personal mark over the original thread.
 * Only join complementary records. Two discussions at the same offsets are ambiguous. */
export function resolveSegmentMark(
  marks: readonly ZhihuSegmentMark[],
): ResolvedMark | undefined {
  if (marks.length === 1) return marks[0];
  if (marks.length !== 2) return undefined;
  const [first, second] = marks;
  const [thread, personal] = first.seg_info ? [first, second] : [second, first];
  if (
    thread.start_index !== personal.start_index ||
    thread.end_index !== personal.end_index ||
    thread.master_seg_info ||
    personal.seg_info ||
    thread.seg_info?.is_like !== false ||
    personal.master_seg_info?.is_like !== true ||
    thread.seg_info.is_span ||
    personal.master_seg_info.is_span
  )
    return undefined;
  return {
    ...thread,
    master_seg_info: personal.master_seg_info,
    hasPersonalMark: true,
  };
}

/** Group within a single paragraph before the renderer discards overlapping ranges. */
export function paragraphMarks(
  marks: readonly ZhihuSegmentMark[],
): ResolvedMark[] {
  if (marks.length < 2) return [...marks];
  const ranges = new Map<string, ZhihuSegmentMark[]>();
  for (const mark of marks) {
    const key = `${mark.start_index}:${mark.end_index}`;
    const group = ranges.get(key);
    if (group) group.push(mark);
    else ranges.set(key, [mark]);
  }
  return Array.from(ranges.values()).flatMap(
    (group) => resolveSegmentMark(group) ?? group,
  );
}
