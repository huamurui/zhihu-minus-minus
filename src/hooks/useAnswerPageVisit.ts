import { useState } from 'react';

/**
 * A number that changes when a link opens another answer over the answer page.
 *
 * The router then only replaces the page's params. Paging between answers also
 * writes the shown id to the params, but with the same id as `pagedId`, which a
 * link does not carry.
 */
export function useAnswerPageVisit(id: string, pagedId?: string): number {
  const [page, setPage] = useState({ id, visit: 0 });
  if (page.id === id) return page.visit;
  const visit = pagedId === id ? page.visit : page.visit + 1;
  setPage({ id, visit });
  return visit;
}
