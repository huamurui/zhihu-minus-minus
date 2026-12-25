import { Stack, useLocalSearchParams } from 'expo-router';
import {
  act,
  renderRouter,
  screen,
  testRouter,
} from 'expo-router/testing-library';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { ModalOriginPaneContext } from '../src/features/adaptive-layout/PaneContext';
import { useAppRouter } from '../src/hooks/useAppRouter';

interface StackState {
  routes: { state?: StackState }[];
}

let open: (href: string) => void;

function List() {
  const router = useAppRouter();
  useEffect(() => {
    open = (href) => router.push(href as never);
  });
  return <Text>列表</Text>;
}

function Answer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Text>{`回答 ${id}`}</Text>;
}

const routes = {
  _layout: () => <Stack />,
  index: List,
  'answer/[id]': Answer,
};

function stackDepth(result: { getRouterState(): unknown }) {
  const root = result.getRouterState() as StackState;
  return (root.routes[0]?.state ?? root).routes.length;
}

test('连点同一条，只打开一个页面', async () => {
  const result = await renderRouter(routes);
  await act(() => {
    open('/answer/1');
    open('/answer/1');
  });
  expect(stackDepth(result)).toBe(2);
});

test('连点两条不同的内容，只打开先点的那条', async () => {
  const result = await renderRouter(routes);
  await act(() => open('/answer/1'));
  // 新页面已经打开，但动画还没盖住列表。
  await act(() => open('/answer/2'));
  expect(stackDepth(result)).toBe(2);
  expect(screen.getByText('回答 1')).toBeTruthy();
});

test('返回后可以马上再打开', async () => {
  const result = await renderRouter(routes);
  await act(() => open('/answer/1'));
  await testRouter.back('/');
  await act(() => open('/answer/1'));
  expect(stackDepth(result)).toBe(2);
});

test('双栏里从左栏弹出的预览，点里面的链接照常打开', async () => {
  const twoPane = { width: 400, height: 800, visible: true, twoPane: true };
  const result = await renderRouter({
    ...routes,
    index: () => (
      <ModalOriginPaneContext.Provider value={twoPane}>
        <List />
      </ModalOriginPaneContext.Provider>
    ),
  });
  // 上一个用例刚打开过 1，不到一秒，换别的编号。
  await act(() => open('/answer/3'));
  await act(() => open('/answer/4'));
  expect(stackDepth(result)).toBe(3);
});
