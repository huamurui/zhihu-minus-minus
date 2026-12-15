import { createContext, useContext } from 'react';
import type { PaneRoute } from './layout';

export const PaneReadingContext = createContext<{
  expanded: boolean;
  toggle: () => void;
} | null>(null);

export const SelectedContentContext = createContext<string | undefined>(
  undefined,
);

export function usePaneSelection(type: string, id: string | number) {
  return useContext(SelectedContentContext) === `${type}:${id}`;
}

const types: Record<string, string> = {
  'answer/[id]': 'answers',
  'article/[id]': 'articles',
  'pin/[id]': 'pins',
  answer: 'answers',
  article: 'articles',
  pin: 'pins',
  question: 'questions',
};

/** Identify the first detail above the list, even while reading a nested link. */
export function selectedContentKey(
  route: PaneRoute & { params?: object },
): string | undefined {
  const params = route.params;
  if (!params) return;
  if (
    route.name === 'guest/detail' &&
    'item' in params &&
    typeof params.item === 'string'
  ) {
    try {
      const item: unknown = JSON.parse(params.item);
      if (
        item &&
        typeof item === 'object' &&
        'type' in item &&
        typeof item.type === 'string' &&
        'id' in item &&
        (typeof item.id === 'string' || typeof item.id === 'number')
      )
        return `${item.type}:${item.id}`;
    } catch {
      // A malformed external preview cannot identify a list selection.
    }
    return;
  }
  if (
    !('id' in params) ||
    (typeof params.id !== 'string' && typeof params.id !== 'number')
  )
    return;
  const type =
    route.name === 'comments/[id]' &&
    'type' in params &&
    typeof params.type === 'string'
      ? types[params.type]
      : types[route.name];
  return type ? `${type}:${params.id}` : undefined;
}
