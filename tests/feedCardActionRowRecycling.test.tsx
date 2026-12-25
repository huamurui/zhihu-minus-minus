import { fireEvent, render } from '@testing-library/react-native';
import type React from 'react';
import { FeedCardActionRow } from '../src/components/FeedCardActionRow';

const mockIconRender = jest.fn();

jest.mock('@/components/icons/Icon', () => ({
  // 和真的图标一样，属性没变就不重画。
  Icon: jest
    .requireActual<typeof import('react')>('react')
    .memo(({ name }: { name: string }) => {
      mockIconRender(name);
      return null;
    }),
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useSharedValue: (value: unknown) =>
    jest.requireActual<typeof import('react')>('react').useState({ value })[0],
  useAnimatedStyle: () => ({}),
}));
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({}) }));
jest.mock('../src/api/zhihu', () => ({}));
jest.mock('../src/utils/contentCache', () => ({}));
jest.mock('../src/components/CollectionButton', () => ({
  CollectionButton: () => null,
}));
jest.mock('../src/components/DownvoteButton', () => ({
  DownvoteButton: () => null,
}));
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: jest.requireActual('react-native').Pressable,
}));

function row(
  overrides: Partial<React.ComponentProps<typeof FeedCardActionRow>>,
) {
  return (
    <FeedCardActionRow
      id="1"
      voteCount={10}
      voted={0}
      engagementType="answers"
      commentCount={2}
      voteAction={{ pending: false, onPress: () => {} }}
      onComments={() => {}}
      onMore={() => {}}
      {...overrides}
    />
  );
}

test('a recycled row only redraws what changed and still acts on the new card', async () => {
  const onMore = jest.fn();
  const host = await render(row({}));
  mockIconRender.mockClear();

  await host.rerender(
    row({ id: '2', voteCount: 345, commentCount: 67, onMore }),
  );
  expect(host.getByText('345')).toBeTruthy();
  expect(host.getByText('67')).toBeTruthy();
  expect(mockIconRender).not.toHaveBeenCalled();

  await fireEvent.press(host.getByLabelText('更多操作'));
  expect(onMore).toHaveBeenCalledTimes(1);

  // 赞同状态变了，只有赞同图标要换颜色
  await host.rerender(row({ id: '2', voteCount: 346, voted: 1, onMore }));
  expect(host.getByText('346')).toBeTruthy();
  expect(mockIconRender.mock.calls).toEqual([['triangle-filled']]);
});
