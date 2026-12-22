import { revealListItemTop } from '../src/utils/revealListItem';

function list(scrolled: number) {
  return {
    getLayout: (index: number) =>
      index === 2 ? { x: 0, y: 500, width: 300, height: 1800 } : undefined,
    getFirstItemOffset: () => 40,
    getAbsoluteLastScrollOffset: () => scrolled,
    scrollToOffset: jest.fn(),
  } as unknown as jest.Mocked<
    NonNullable<Parameters<typeof revealListItemTop>[0]>
  >;
}

test('goes back to a row whose top has scrolled away', () => {
  const target = list(1900);
  revealListItemTop(target, 2);
  expect(target.scrollToOffset).toHaveBeenCalledWith({
    offset: 540,
    animated: false,
  });
});

test.each([
  ['the top is still visible', 540, 2],
  ['the row is gone', 1900, -1],
  ['the row was never measured', 1900, 7],
])('stays put when %s', (_reason, scrolled, index) => {
  const target = list(scrolled);
  revealListItemTop(target, index);
  expect(target.scrollToOffset).not.toHaveBeenCalled();
});

test('does nothing before the list exists', () => {
  expect(() => revealListItemTop(null, 0)).not.toThrow();
});
