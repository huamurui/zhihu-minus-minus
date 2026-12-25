import { RecyclerViewManager } from '@shopify/flash-list/dist/recyclerview/RecyclerViewManager';
import type { RecyclerViewProps } from '@shopify/flash-list/dist/recyclerview/RecyclerViewProps';
import { shortenListRow } from '../src/utils/listRowHeight';

const WINDOW = { width: 400, height: 900 };
const FIRST_ITEM_OFFSET = 100;
const COLLAPSED = 520;

interface Row {
  id: string;
}

/** FlashList's own bookkeeping, without the native views. */
function createList(heights: number[]) {
  const data = heights.map((_, index) => ({ id: `answer-${index}` }));
  const manager = new RecyclerViewManager<Row>({
    data,
    keyExtractor: (item: Row) => item.id,
    getItemType: () => 'answer',
    renderItem: () => null,
  } as unknown as RecyclerViewProps<Row>);
  manager.updateLayoutParams(WINDOW, FIRST_ITEM_OFFSET);
  const measure = () => {
    for (let pass = 0; pass < 60; pass++) {
      const rows = [...manager.getRenderStack().values()].map(({ index }) => ({
        index,
        dimensions: { width: WINDOW.width, height: heights[index] },
      }));
      if (!manager.modifyChildrenLayout(rows, data.length)) return;
    }
    throw new Error('列表一直没有稳定下来');
  };
  measure();
  Object.assign(manager, { isFirstPaintOnUiComplete: true });
  measure();
  return {
    heights,
    data,
    manager,
    measure,
    scrollTo(offset: number, velocity = 1) {
      manager.updateScrollOffset(offset, { x: 0, y: velocity });
      measure();
    },
    /** Which mounted view draws each row. */
    views: () =>
      new Map(
        [...manager.getRenderStack()].map(([key, { index }]) => [index, key]),
      ),
  };
}

test.each([900, 1500, 2500, 7000])(
  '%i 高的回答在末尾收起时，屏幕上的卡片不会被拿去画别的回答',
  async (long) => {
    const index = 6;
    const list = createList([
      ...Array<number>(index).fill(COLLAPSED),
      long,
      ...Array<number>(12).fill(170),
    ]);
    const { manager, heights } = list;
    const bottom = () => {
      const { y, height } = manager.getLayout(index);
      return FIRST_ITEM_OFFSET + y + height;
    };
    for (let y = 0; y < bottom() - 540; y += 60) list.scrollTo(y);
    const offset = bottom() - 540;
    list.scrollTo(offset);

    const visible = manager.computeVisibleIndices().toArray();
    expect(visible.length).toBeGreaterThan(2);
    const before = list.views();
    const clipped = long - COLLAPSED;
    shortenListRow(
      {
        props: { data: list.data },
        getLayout: (row) => manager.getLayout(row),
      },
      index,
      clipped,
    );
    // 瞬移会被当成极快的滑动；第二次报同一个位置时速度为 0。
    manager.updateScrollOffset(offset - clipped, { x: 0, y: -clipped / 200 });
    manager.updateScrollOffset(offset - clipped, { x: 0, y: 0 });
    const announced = list.views();
    heights[index] = COLLAPSED;
    list.measure();
    const after = list.views();
    for (const row of visible) {
      expect(announced.get(row)).toBe(before.get(row));
      expect(after.get(row)).toBe(before.get(row));
    }
    // 真正量过以后，后面的回答就在提前算好的位置上。
    expect(manager.getLayout(index + 1).y).toBe(
      manager.getLayout(index).y + COLLAPSED,
    );
  },
);
