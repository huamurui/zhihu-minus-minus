import { act, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState, View } from 'react-native';
import {
  EdgeSwipeGesture,
  useEdgeSwipeState,
} from '../src/features/adaptive-layout/EdgeSwipeBack';

type HitSlop = { left?: number; right?: number };
let mockGesture: { config: { hitSlop?: HitSlop } } | undefined;
jest.mock('react-native-gesture-handler', () => {
  jest.requireActual('react-native-gesture-handler/jestSetup');
  return {
    ...jest.requireActual('react-native-gesture-handler'),
    GestureDetector: ({
      gesture,
      children,
    }: {
      gesture: typeof mockGesture;
      children: ReactNode;
    }) => {
      mockGesture = gesture;
      return children;
    },
  };
});
jest.mock('react-native-reanimated', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: {
      View: jest.requireActual('react-native').View,
      createAnimatedComponent: (component: unknown) => component,
    },
    useSharedValue: (value: unknown) => react.useRef({ value }).current,
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: number) => value,
    runOnJS: (callback: () => void) => callback,
    runOnUI: (callback: () => void) => callback,
  };
});
const mockInsets = jest.fn<Promise<{ left: number; right: number }>, []>();
jest.mock('@/modules/predictive-back', () => ({
  getBackGestureInsets: () => mockInsets(),
}));

function Page({ enabled = true }: { enabled?: boolean }) {
  const { state } = useEdgeSwipeState(400);
  return (
    <EdgeSwipeGesture
      state={state}
      enabled={enabled}
      defaultMode="both"
      sourceKey="question"
      destinationKey="home"
      onCommit={() => undefined}
    >
      <View />
    </EdgeSwipeGesture>
  );
}

const hitSlop = () => mockGesture?.config.hitSlop;

beforeEach(() => mockInsets.mockReset());

test('drags starting where Android begins its own Back gesture are left to it', async () => {
  mockInsets.mockResolvedValue({ left: 30, right: 24 });
  await render(<Page />);
  await waitFor(() => expect(hitSlop()).toEqual({ left: -30, right: -24 }));
});

test('the whole width swipes back when Android uses buttons', async () => {
  mockInsets.mockResolvedValue({ left: 0, right: 0 });
  await render(<Page />);
  await act(async () => undefined);
  // `-0` and `0` reserve the same nothing.
  expect(hitSlop()?.left ?? 0).toBeCloseTo(0);
  expect(hitSlop()?.right ?? 0).toBeCloseTo(0);
});

test('a navigation mode changed in system settings applies on return', async () => {
  const listeners: ((state: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _event: string,
    listener: (state: string) => void,
  ) => {
    listeners.push(listener);
    return { remove: () => undefined };
  }) as unknown as typeof AppState.addEventListener);
  mockInsets.mockResolvedValue({ left: 0, right: 0 });
  await render(<Page />);
  await act(async () => undefined);
  mockInsets.mockResolvedValue({ left: 30, right: 30 });
  await act(async () => {
    for (const listener of listeners) listener('active');
  });
  expect(hitSlop()).toEqual({ left: -30, right: -30 });
});
