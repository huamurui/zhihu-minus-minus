import { followTabs, type TabStrip } from '../src/utils/tabFollow';

/** 八个 90 宽的标签，一屏放得下四个。 */
const strip: TabStrip = {
  viewport: 360,
  content: 720,
  tabs: Array.from({ length: 8 }, (_, index) => ({ x: index * 90, width: 90 })),
};
const at = (page: number, offset: number) => ({ page, offset });
const settle = (page: number, offset: number, to: number, on = strip) =>
  followTabs(at(page, offset), to, on);
const isShown = (index: number, offset: number, on = strip) =>
  on.tabs[index].x >= offset &&
  on.tabs[index].x + on.tabs[index].width <= offset + on.viewport;

test('停下来时，选中的标签和它左右两个都完整露出来', () => {
  let anchor = at(0, 0);
  for (const page of [1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0]) {
    const next = followTabs(anchor, page, strip);
    anchor = next.anchor;
    expect(next.offset).toBe(anchor.offset);
    for (const index of [page - 1, page, page + 1]) {
      if (strip.tabs[index]) expect(isShown(index, next.offset)).toBe(true);
    }
  }
  expect(anchor.offset).toBe(0);
});

test('左右都已经露着时不动，来回点相邻的标签不会来回挪', () => {
  expect(settle(0, 0, 1).offset).toBe(0);
  expect(settle(1, 0, 2).offset).toBe(0);
  const moved = settle(2, 0, 3);
  expect(moved.offset).toBe(90);
  expect(settle(3, 90, 2).offset).toBe(90);
  expect(settle(2, 90, 3).offset).toBe(90);
});

test('要动的时候跟着手指走，半路退回来就回到原处', () => {
  const start = at(2, 0);
  expect(followTabs(start, 2.25, strip).offset).toBeCloseTo(22.5);
  expect(followTabs(start, 2.5, strip).offset).toBeCloseTo(45);
  expect(followTabs(start, 2.5, strip).anchor).toEqual(start);
  expect(followTabs(start, 2, strip).offset).toBe(0);
});

test('一帧里翻过好几页，和一页一页翻过去停在同一个地方', () => {
  let anchor = at(1, 0);
  for (const page of [2, 3, 4, 5]) {
    anchor = followTabs(anchor, page, strip).anchor;
  }
  expect(followTabs(at(1, 0), 5, strip).anchor).toEqual(anchor);
  expect(followTabs(at(1, 0), 5.5, strip).anchor).toEqual(anchor);
});

test('自己拨过标签栏以后再翻页，从拨到的位置接着走，不会先跳一下', () => {
  const dragged = at(0, 300);
  expect(followTabs(dragged, 0.01, strip).offset).toBeCloseTo(297, 0);
  expect(followTabs(dragged, 1, strip).offset).toBe(0);
});

test('放不下三个标签时，选中的放在正中间', () => {
  const narrow = { ...strip, viewport: 200 };
  const { offset } = settle(3, 100, 4, narrow);
  expect(offset + 100).toBe(4 * 90 + 45);
});

test('不会滚过头，全放得下时不滚', () => {
  expect(settle(6, 300, 7).offset).toBe(360);
  expect(settle(7, 360, 9).offset).toBe(360);
  expect(settle(0, 0, -0.3).offset).toBe(0);
  expect(settle(0, 0, 7, { ...strip, viewport: 800 }).offset).toBe(0);
});
