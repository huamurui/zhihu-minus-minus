import { fireEvent, render } from '@testing-library/react-native';
import { Pressable } from 'react-native';
import { voteContent } from '../src/api/zhihu';
import { DownvoteButton } from '../src/components/DownvoteButton';
import { LikeButton } from '../src/components/LikeButton';

jest.mock('../src/api/zhihu', () => ({ voteContent: jest.fn() }));
jest.mock('../src/api/zhihu/voters', () => ({
  voteContent: (...args: unknown[]) =>
    jest.requireMock('../src/api/zhihu').voteContent(...args),
}));
jest.mock('@tanstack/react-query', () => ({
  notifyManager: { schedule: (callback: () => void) => callback() },
  useQueryClient: () => ({}),
}));
jest.mock('@/components/icons/Icon', () => ({ Icon: () => null }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useAnimatedStyle: (callback: () => unknown) => callback(),
  useSharedValue: (value: number) => ({ value }),
  withSequence: (...values: number[]) => values.at(-1),
  withSpring: (value: number) => value,
  withTiming: (value: number) => value,
}));
jest.mock('../src/components/VoteTriangle', () => ({
  VoteTriangle: () => null,
}));
jest.mock('../src/components/BouncyButton', () => ({
  BouncyButton: (props: import('react-native').PressableProps) => {
    const { Pressable: Button } =
      jest.requireActual<typeof import('react-native')>('react-native');
    // fireEvent would wait for the request, which never ends here.
    return (
      <Button {...props} onPress={(event) => void props.onPress?.(event)} />
    );
  },
}));
jest.mock('../src/utils/contentCache', () => ({
  updateContentInteractionCaches: jest.fn(),
}));
jest.mock('../src/utils/toast', () => ({ showToast: jest.fn() }));

test.each([
  ['赞同', <LikeButton key="up" id="synthetic" count={5} voted={0} />],
  ['反对', <DownvoteButton key="down" id="synthetic" voted={0} />],
])(
  'tapping %s twice quickly does not reach the card around it',
  async (_name, button) => {
    jest.mocked(voteContent).mockReset();
    jest.mocked(voteContent).mockReturnValue(new Promise(() => {}));
    const openCard = jest.fn();
    const host = await render(
      <Pressable testID="card" accessible={false} onPress={openCard}>
        {button}
      </Pressable>,
    );
    await fireEvent.press(host.getByRole('button'));
    expect(host.getByRole('button')).toBeDisabled();
    await fireEvent.press(host.getByRole('button'));
    expect(voteContent).toHaveBeenCalledTimes(1);
    expect(openCard).not.toHaveBeenCalled();
  },
);
