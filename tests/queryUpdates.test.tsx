import {
  QueryClient,
  QueryClientProvider,
  skipToken,
  useQuery,
} from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import { holdQueryUpdates } from '../src/utils/queryUpdates';

let client: QueryClient;
let drawn: unknown[];
const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

function Answer() {
  const { data } = useQuery({ queryKey: ['answer'], queryFn: skipToken });
  drawn.push(data);
  return null;
}

beforeEach(async () => {
  jest.useFakeTimers();
  client = new QueryClient();
  client.setQueryData(['answer'], '旧');
  drawn = [];
  await render(
    <QueryClientProvider client={client}>
      <Answer />
    </QueryClientProvider>,
  );
  await wait(0);
  drawn.length = 0;
});
afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

test('平时数据一到界面就重画', async () => {
  client.setQueryData(['answer'], '新');
  await wait(0);
  expect(drawn).toEqual(['新']);
});

test('压住期间到达的数据不重画界面，松开后只补画一遍', async () => {
  const release = holdQueryUpdates();
  client.setQueryData(['answer'], '一');
  await wait(200);
  client.setQueryData(['answer'], '二');
  await wait(200);
  expect(drawn).toEqual([]);
  // 数据本身照常进了缓存
  expect(client.getQueryData(['answer'])).toBe('二');

  release();
  await wait(0);
  expect(drawn).toEqual(['二']);

  client.setQueryData(['answer'], '三');
  await wait(0);
  expect(drawn).toEqual(['二', '三']);
});

test('两处同时压住时，都松开才重画；同一处松开两次只算一次', async () => {
  const first = holdQueryUpdates();
  const second = holdQueryUpdates();
  client.setQueryData(['answer'], '新');
  first();
  first();
  await wait(100);
  expect(drawn).toEqual([]);
  second();
  await wait(0);
  expect(drawn).toEqual(['新']);
});
