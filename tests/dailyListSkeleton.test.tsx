import { render, screen } from '@testing-library/react-native';
import { DailyListSkeleton } from '../src/components/DailyListSkeleton';

jest.mock('react-native-reanimated', () => {
  const { View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View },
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: (compute: () => object) => compute(),
    withRepeat: (value: number) => value,
    withSequence: (value: number) => value,
    withTiming: (value: number) => value,
  };
});

/** 应用里量到的日报卡片高度：图片 70，加上下内边距。 */
const CARD_HEIGHT = 91;

test('先占住日期那一行，内容出来时卡片不会往下掉', async () => {
  await render(<DailyListSkeleton height={600} cardGap={10} />);
  const [first] = screen.getByTestId('daily-skeleton').children;
  expect(typeof first === 'object' && first.props.testID).toBe(
    'daily-skeleton-date',
  );
});

test.each([600, 900, 1400])('屏幕高 %i 时卡片铺满到底', async (height) => {
  await render(<DailyListSkeleton height={height} cardGap={10} />);
  const cards = screen.getAllByTestId('daily-skeleton-card').length;
  expect(cards * (CARD_HEIGHT + 10)).toBeGreaterThanOrEqual(height);
});

test('读屏只读一次正在加载，不逐条念灰条', async () => {
  await render(<DailyListSkeleton height={600} cardGap={10} />);
  expect(screen.getAllByLabelText('正在加载')).toHaveLength(1);
});
