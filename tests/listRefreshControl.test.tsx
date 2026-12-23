import { act, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ListRefreshControl } from '../src/components/ListRefreshControl.android';
import type { PullToRefreshProps } from '../src/components/PullToRefresh.types';

let mockPull: PullToRefreshProps;
jest.mock('../src/components/PullToRefresh', () => ({
  PullToRefresh: (props: PullToRefreshProps) => {
    mockPull = props;
    return props.children;
  },
}));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const control = (refreshing: boolean, onRefresh?: () => void) => (
  <ListRefreshControl refreshing={refreshing} onRefresh={onRefresh}>
    <Text>列表</Text>
  </ListRefreshControl>
);
const pull = () => act(async () => void mockPull.onRefresh());

test('手指拉出来的刷新一直显示到结束', async () => {
  const onRefresh = jest.fn();
  const host = await render(control(false, onRefresh));
  expect(host.getByText('列表')).toBeTruthy();
  await pull();
  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(mockPull.refreshing).toBe(true);
  await host.rerender(control(true, onRefresh));
  await act(async () => jest.advanceTimersByTime(5000));
  expect(mockPull.refreshing).toBe(true);
  await host.rerender(control(false, onRefresh));
  expect(mockPull.refreshing).toBe(false);
});

test('后台自己更新时不下移列表', async () => {
  const host = await render(control(false, jest.fn()));
  await host.rerender(control(true, jest.fn()));
  expect(mockPull.refreshing).toBe(false);
});

test('页面没有真的开始刷新时，列表会收回去', async () => {
  await render(control(false, jest.fn()));
  await pull();
  expect(mockPull.refreshing).toBe(true);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(mockPull.refreshing).toBe(false);
});

test('不能刷新的页面拉不动', async () => {
  const host = await render(control(false));
  expect(mockPull.enabled).toBe(false);
  await host.rerender(control(false, jest.fn()));
  expect(mockPull.enabled).toBe(true);
});
