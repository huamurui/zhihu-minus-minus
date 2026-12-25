import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { createElement, type PropsWithChildren } from 'react';
import { getAnswer } from '../src/api/zhihu';
import { useNeighborAnswerPrefetch } from '../src/hooks/useNeighborAnswerPrefetch';

jest.mock('../src/api/zhihu', () => ({ getAnswer: jest.fn() }));
jest.mock('../src/features/rich-content', () =>
  jest.requireActual('../src/features/rich-content/queryPolicy'),
);
let mockActive = true;
jest.mock('../src/hooks/useActiveScreen', () => ({
  useActiveScreen: () => mockActive,
}));
// 当前是 e（下标 4），预加载半径 2：邻居按远近为 d、f、c、g
const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
const neighbors = ['d', 'f', 'c', 'g'];
const clients: QueryClient[] = [];

beforeEach(() => {
  mockActive = true;
  jest.mocked(getAnswer).mockReset();
  jest.mocked(getAnswer).mockImplementation(() => new Promise(() => {}));
});

afterEach(() => {
  for (const client of clients) client.clear();
  clients.length = 0;
});

interface PrefetchProps {
  answerIds: string[];
  currentPage: number;
  active: boolean;
  enabled?: boolean;
}

async function renderPrefetch(enabled = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  const host = await renderHook(
    ({ answerIds, currentPage, active, enabled }: PrefetchProps) => {
      mockActive = active;
      useNeighborAnswerPrefetch(answerIds, currentPage, enabled);
    },
    {
      initialProps: { answerIds: ids, currentPage: 4, active: true, enabled },
      wrapper: ({ children }: PropsWithChildren) =>
        createElement(QueryClientProvider, { client }, children),
    },
  );
  return { client, host };
}

function requestedIds() {
  return jest.mocked(getAnswer).mock.calls.map((call) => call[0]);
}

function requestSignal(id: string) {
  const signal = jest
    .mocked(getAnswer)
    .mock.calls.find((call) => call[0] === id)?.[2]?.signal;
  if (!signal) throw new Error(`Missing request signal for ${id}`);
  return signal;
}

test('starts neighboring requests without waiting for an idle callback', async () => {
  const { host } = await renderPrefetch();
  expect(requestedIds()).toEqual(neighbors);
  await host.unmount();
});

test('does not preload Web answer details while disabled for guest reading', async () => {
  const { host } = await renderPrefetch(false);
  expect(getAnswer).not.toHaveBeenCalled();

  await host.rerender({
    answerIds: ids,
    currentPage: 3,
    active: true,
    enabled: false,
  });

  expect(getAnswer).not.toHaveBeenCalled();
  await host.unmount();
});

test('switching to guest mode cancels pending Web preloads', async () => {
  const { host } = await renderPrefetch();
  const signals = neighbors.map(requestSignal);

  await host.rerender({
    answerIds: ids,
    currentPage: 4,
    active: true,
    enabled: false,
  });

  expect(signals.every((signal) => signal.aborted)).toBe(true);
  expect(requestedIds()).toEqual(neighbors);
  await host.unmount();
});

test('promoting a neighbor retains its request before the visible observer becomes enabled', async () => {
  const { client, host } = await renderPrefetch();
  const fSignal = requestSignal('f');
  const cSignal = requestSignal('c');
  const observer = new QueryObserver(client, {
    queryKey: ['answer-detail', 'f'],
    queryFn: ({ signal }) => getAnswer('f', undefined, { signal }),
    enabled: false,
  });
  const unsubscribe = observer.subscribe(() => {});

  // 滑到 f：新窗口是 e、g、d、h，c 离开窗口
  await host.rerender({ answerIds: ids, currentPage: 5, active: true });

  expect(
    client
      .getQueryCache()
      .find({ queryKey: ['answer-detail', 'f'] })
      ?.isActive(),
  ).toBe(false);
  expect(fSignal.aborted).toBe(false);
  expect(cSignal.aborted).toBe(true);
  expect(requestedIds()).toEqual([...neighbors, 'e', 'h']);
  await host.unmount();
  await act(() => unsubscribe());
});

test('list updates with the same current and neighboring IDs do not abort or duplicate requests', async () => {
  const { host } = await renderPrefetch();
  const signals = neighbors.map(requestSignal);

  await host.rerender({
    answerIds: ['x', 'y', 'c', 'd', 'e', 'f', 'g', 'z', 'w'],
    currentPage: 4,
    active: true,
  });

  expect(signals.some((signal) => signal.aborted)).toBe(false);
  expect(requestedIds()).toEqual(neighbors);
  await host.unmount();
});

test('a changed neighbor window retains shared requests and cancels abandoned work', async () => {
  const { host } = await renderPrefetch();
  const dSignal = requestSignal('d');
  const fSignal = requestSignal('f');

  await host.rerender({
    answerIds: ['a', 'b', 'c', 'd', 'e', 'x', 'g', 'h', 'i'],
    currentPage: 4,
    active: true,
  });

  expect(dSignal.aborted).toBe(false);
  expect(fSignal.aborted).toBe(true);
  expect(requestedIds()).toEqual([...neighbors, 'x']);
  await host.unmount();
});

test('leaving the screen cancels inactive requests while retaining a visible observer', async () => {
  const { client, host } = await renderPrefetch();
  const dSignal = requestSignal('d');
  const otherSignals = ['f', 'c', 'g'].map(requestSignal);
  const observer = new QueryObserver(client, {
    queryKey: ['answer-detail', 'd'],
    queryFn: ({ signal }) => getAnswer('d', undefined, { signal }),
  });
  const unsubscribe = observer.subscribe(() => {});

  await host.rerender({ answerIds: ids, currentPage: 4, active: false });

  expect(dSignal.aborted).toBe(false);
  expect(otherSignals.every((signal) => signal.aborted)).toBe(true);
  expect(requestedIds()).toEqual(neighbors);
  await host.unmount();
  expect(dSignal.aborted).toBe(false);
  await act(() => unsubscribe());
});

test('unmounting cancels all inactive neighboring requests', async () => {
  const { host } = await renderPrefetch();
  const signals = neighbors.map(requestSignal);

  await host.unmount();

  expect(signals.every((signal) => signal.aborted)).toBe(true);
});
