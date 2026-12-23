import { scrollListToTop } from '@/utils/scrollListToTop';

function createList(data: unknown[] | null, firstItemOffset = 0) {
  return {
    props: { data },
    getFirstItemOffset: () => firstItemOffset,
    scrollToIndex: jest.fn(async () => {}),
    scrollToOffset: jest.fn(),
  };
}

test('scrolls through scrollToIndex so height changes cannot stop it half-way', () => {
  const list = createList([{ id: 1 }], 180);
  scrollListToTop(list);
  expect(list.scrollToOffset).not.toHaveBeenCalled();
  // Ends at 0, above the header and top padding that precede the first item.
  expect(list.scrollToIndex).toHaveBeenCalledWith({
    index: 0,
    animated: true,
    viewOffset: -180,
  });
});

test.each([[[]], [null]])(
  'falls back to an offset for a list without items',
  (data) => {
    const list = createList(data);
    scrollListToTop(list);
    expect(list.scrollToIndex).not.toHaveBeenCalled();
    expect(list.scrollToOffset).toHaveBeenCalledWith({
      offset: 0,
      animated: true,
    });
  },
);

test('ignores a list that is not mounted', () => {
  expect(() => scrollListToTop(null)).not.toThrow();
});
