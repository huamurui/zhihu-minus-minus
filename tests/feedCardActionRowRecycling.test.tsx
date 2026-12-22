import { fireEvent, render } from '@testing-library/react-native';
import type React from 'react';
import { FeedCardActionRow } from '../src/components/FeedCardActionRow';

const mockSvgRender = jest.fn();
const mockMoreIconRender = jest.fn();

jest.mock('react-native-svg', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children?: React.ReactNode }) => {
      mockSvgRender();
      return <View>{children}</View>;
    },
    Path: () => null,
  };
});
jest.mock('@expo/vector-icons/Ionicons', () => () => {
  mockMoreIconRender();
  return null;
});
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
  mockSvgRender.mockClear();
  mockMoreIconRender.mockClear();

  await host.rerender(
    row({ id: '2', voteCount: 345, commentCount: 67, onMore }),
  );
  expect(host.getByText('345')).toBeTruthy();
  expect(host.getByText('67')).toBeTruthy();
  expect(mockSvgRender).not.toHaveBeenCalled();
  expect(mockMoreIconRender).not.toHaveBeenCalled();

  await fireEvent.press(host.getByLabelText('更多操作'));
  expect(onMore).toHaveBeenCalledTimes(1);

  // 赞同状态变了，只有赞同图标要换颜色
  await host.rerender(row({ id: '2', voteCount: 346, voted: 1, onMore }));
  expect(host.getByText('346')).toBeTruthy();
  expect(mockSvgRender).toHaveBeenCalledTimes(1);
});
