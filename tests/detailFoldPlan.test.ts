import {
  planDetailCollapse,
  planDetailExpand,
} from '../src/utils/detailFoldPlan';

const base = {
  keptBottom: 300,
  lineHeight: 22,
  clippedHeight: 500,
  viewTop: 90,
  screenBottom: 800,
  offset: 0,
  maxOffset: 5000,
};
/** 按钮在屏幕上的位置：收起之前，和滑完以后。 */
const tail = (geometry: typeof base) => {
  const plan = planDetailCollapse(geometry);
  return {
    before: geometry.keptBottom + geometry.clippedHeight,
    after: plan.keptBottom,
  };
};

test('前几行看得见时收起，它们不动，下面的内容滑上来', () => {
  const plan = planDetailCollapse({ ...base, clippedHeight: 200 });
  expect(plan).toMatchObject({ anchor: 'kept', shift: 0, slide: 200 });
  expect(plan.keptBottom).toBe(300);
});

test('只差不到两行就看不见时，改为按钮不动', () => {
  const visible = { ...base, offset: 600, keptBottom: 90 + 44 };
  expect(planDetailCollapse(visible).anchor).toBe('kept');
  expect(planDetailCollapse({ ...visible, keptBottom: 90 + 43 }).anchor).toBe(
    'tail',
  );
});

test('看过回答再滚回来收起，按钮和回答一点不动', () => {
  const geometry = { ...base, offset: 900, keptBottom: -100 };
  expect(planDetailCollapse(geometry)).toMatchObject({
    anchor: 'tail',
    shift: -500,
    slide: 0,
  });
  const { before, after } = tail(geometry);
  expect(after).toBe(before);
});

test('描述超过一屏、在末尾收起时，页面回到顶部，按钮滑完剩下的距离', () => {
  const geometry = {
    ...base,
    offset: 700,
    keptBottom: -400,
    clippedHeight: 1100,
  };
  const plan = planDetailCollapse(geometry);
  expect(plan).toMatchObject({ anchor: 'tail', shift: -700, slide: 400 });
  const { before, after } = tail(geometry);
  expect(before - after).toBe(plan.slide);
});

test('回答太少时，先停在收起以后能滚到的位置', () => {
  const plan = planDetailCollapse({ ...base, offset: 100, maxOffset: 550 });
  expect(plan).toMatchObject({ anchor: 'kept', shift: -50 });
  expect(plan.slide).toBe(450);
  // 收起以后不满一屏，只能停在顶部。
  expect(
    planDetailCollapse({ ...base, offset: 100, maxOffset: 300 }).shift,
  ).toBe(-100);
});

test('屏幕外的那段不用滑', () => {
  expect(planDetailCollapse({ ...base, clippedHeight: 3000 }).slide).toBe(500);
  const visible = { keptBottom: 300, clippedHeight: 200, screenBottom: 800 };
  expect(planDetailExpand(visible)).toBe(200);
  expect(planDetailExpand({ ...visible, clippedHeight: 3000 })).toBe(500);
  expect(planDetailExpand({ ...visible, keptBottom: 900 })).toBe(0);
});
