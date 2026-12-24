import { act, render } from '@testing-library/react-native';
import { type RefreshControlProps, Text } from 'react-native';
import { ListRefreshControl as IosRefreshControl } from '../src/components/ListRefreshControl';
import { ListRefreshControl } from '../src/components/ListRefreshControl.android';
import type { PullToRefreshProps } from '../src/components/PullToRefresh.types';

let mockPull: PullToRefreshProps;
jest.mock('../src/components/Themed', () => ({ useThemeColor: () => '#00f' }));
jest.mock('../src/components/PullToRefresh', () => ({
  PullToRefresh: (props: PullToRefreshProps) => {
    mockPull = props;
    return props.children;
  },
}));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const control = (
  refreshing: boolean,
  onRefresh?: () => void,
  loading = false,
) => (
  <ListRefreshControl
    loading={loading}
    refreshing={refreshing}
    onRefresh={onRefresh}
  >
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

test('页面自己在转圈时拉不动，加载完才能拉', async () => {
  const onRefresh = jest.fn();
  const host = await render(control(false, onRefresh, true));
  expect(mockPull.enabled).toBe(false);
  await host.rerender(control(false, onRefresh));
  expect(mockPull.enabled).toBe(true);
});

test('加载失败后下拉，页面开始转圈时下拉的圈就收起，之后也不再出现', async () => {
  const onRefresh = jest.fn();
  const host = await render(control(false, onRefresh));
  await pull();
  expect(mockPull.refreshing).toBe(true);
  await host.rerender(control(true, onRefresh, true));
  expect(mockPull.refreshing).toBe(false);
  // 列表已经回来，页面其他部分还在刷新。
  await host.rerender(control(true, onRefresh));
  expect(mockPull.refreshing).toBe(false);
});

describe('iOS', () => {
  // 系统的下拉关不掉，只能让它马上收回去。
  const iosProps = (loading: boolean, onRefresh: () => void) => {
    const element = IosRefreshControl({ loading, refreshing: true, onRefresh });
    return element.props as RefreshControlProps;
  };

  test('页面自己在转圈时，下拉不刷新，也不留着圈', () => {
    const onRefresh = jest.fn();
    const props = iosProps(true, onRefresh);
    props.onRefresh?.();
    expect(onRefresh).not.toHaveBeenCalled();
    expect(props.refreshing).toBe(false);
  });

  test('平时照常刷新', () => {
    const onRefresh = jest.fn();
    const props = iosProps(false, onRefresh);
    props.onRefresh?.();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(props.refreshing).toBe(true);
  });
});
