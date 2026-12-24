import { planCollapse } from '../src/utils/answerCollapsePlan';

/** 屏幕 800 高，标题栏到 116；卡片收起后 500 高，其中正文留到 380。 */
const base = {
  height: 9000,
  keptBottom: 380,
  clippedHeight: 8500,
  viewTop: 116,
  viewBottom: 780,
  screenBottom: 800,
  offset: 5000,
  maxOffset: 40000,
};

/** 收起后某个位置在屏幕上的纵坐标：卡片顶之后的内容会跟着滚动位置走。 */
const after = (top: number, shift: number) => top - shift;

test('作者行还在屏幕里，只露出一半也不动', () => {
  for (const top of [300, 116, 90]) {
    expect(planCollapse({ ...base, top })).toEqual(
      expect.objectContaining({ anchor: 'kept', shift: 0 }),
    );
  }
});

test('作者行滑走了，但要留下的字还看得见，就不动', () => {
  // 保留的正文到 380 - 100 = 280，标题栏下还看得见 164。
  expect(planCollapse({ ...base, top: -100 })).toEqual(
    expect.objectContaining({ anchor: 'kept', shift: 0 }),
  );
});

test('要留下的字只剩渐隐的一两行时，改成从头看起', () => {
  const { anchor, shift } = planCollapse({ ...base, top: -220 });
  expect(anchor).toBe('top');
  expect(after(-220, shift)).toBe(base.viewTop);
});

test('读到中间收起，作者行贴到标题栏下沿', () => {
  const { anchor, shift } = planCollapse({ ...base, top: -4000 });
  expect(anchor).toBe('top');
  expect(after(-4000, shift)).toBe(base.viewTop);
});

test('末尾已经在屏幕里，操作行和下一篇不动', () => {
  // 卡片底在 500，操作行从 380 开始。
  const { anchor, shift } = planCollapse({
    ...base,
    top: -8500,
    offset: 20000,
  });
  expect(anchor).toBe('end');
  const height = base.height - base.clippedHeight;
  expect(after(-8500, shift) + height).toBe(500);
});

test('作者行和末尾同时看得见时，作者行优先', () => {
  expect(
    planCollapse({ ...base, top: 130, height: 600, clippedHeight: 100 }),
  ).toEqual(expect.objectContaining({ anchor: 'kept', shift: 0 }));
});

test('落点不超出列表的头和尾，而且一次算好', () => {
  // 第一篇：上面没有内容可滚。
  expect(planCollapse({ ...base, top: -8500, offset: 8400 }).shift).toBe(-8400);
  // 最后一篇：收起后列表变短，原来的位置不存在了。
  expect(
    planCollapse({ ...base, top: -100, offset: 5000, maxOffset: 13400 }).shift,
  ).toBe(-100);
});

test('下面的内容从屏幕底边升上来，缩得少时只升缩掉的那一截', () => {
  // 保留的正文底边在 280，屏幕底在 800。
  expect(planCollapse({ ...base, top: -100 }).slide).toBe(520);
  expect(
    planCollapse({ ...base, top: -100, height: 620, clippedHeight: 120 }).slide,
  ).toBe(120);
});

test('从头看起时，下面的内容也从屏幕底边升上来', () => {
  // 开头换到标题栏下沿后，保留的正文底边在 116 + 380。
  expect(planCollapse({ ...base, top: -4000 }).slide).toBe(800 - 496);
});

test('不知道会缩多少时，开头看得见就不动，看不见就回到开头', () => {
  const unknown = { ...base, clippedHeight: 0 };
  expect(planCollapse({ ...unknown, top: 116 })).toEqual({
    anchor: 'kept',
    shift: 0,
    slide: 0,
  });
  const { anchor, shift } = planCollapse({ ...unknown, top: -4000 });
  expect(anchor).toBe('top');
  expect(after(-4000, shift)).toBe(base.viewTop);
});
