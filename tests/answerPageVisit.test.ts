import { renderHook } from '@testing-library/react-native';
import { useAnswerPageVisit } from '../src/hooks/useAnswerPageVisit';

test('starts again for a link, not for paging between answers', async () => {
  const { result, rerender } = await renderHook(
    ({ id, pagedId }: { id: string; pagedId?: string }) =>
      useAnswerPageVisit(id, pagedId),
    { initialProps: { id: '1' } },
  );
  const first = result.current;
  await rerender({ id: '2', pagedId: '2' });
  await rerender({ id: '3', pagedId: '3' });
  expect(result.current).toBe(first);
  // A link back to an answer the reader has paged past.
  await rerender({ id: '1' });
  const second = result.current;
  expect(second).not.toBe(first);
  await rerender({ id: '1' });
  await rerender({ id: '2', pagedId: '2' });
  expect(result.current).toBe(second);
  await rerender({ id: '9' });
  expect(result.current).not.toBe(second);
});
