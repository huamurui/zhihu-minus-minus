import { render, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { ContentActionButton } from '../src/components/ContentActionButton';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { createAnimatedComponent: (component: unknown) => component },
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: (read: () => object) => read(),
}));

test('the count is centred below the icon in a touch-transparent overlay outside the button', async () => {
  const host = await render(
    <ContentActionButton cornerCount={{ value: 99999000 }}>
      <Text>icon</Text>
    </ContentActionButton>,
  );
  const button = host.getByRole('button');
  const count = host.getByText('9999.9万');
  const overlay = count.parent;

  expect(within(button).getByText('icon')).toBeTruthy();
  expect(within(button).queryByText('9999.9万')).toBeNull();
  expect(overlay?.parent).toBe(button.parent);
  expect(overlay).toHaveProp('pointerEvents', 'none');
  expect(overlay).toHaveStyle({
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
  });
  expect(count).toHaveStyle({ textAlign: 'center' });
  const { position, left, right, bottom, lineHeight } = StyleSheet.flatten(
    count.props.style,
  );
  expect({ position, left, right, bottom }).toEqual({});
  expect(count).toHaveProp('numberOfLines', 1);
  expect(count).toHaveProp('adjustsFontSizeToFit', true);
  expect(button).toHaveStyle({
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  });
  expect(
    StyleSheet.flatten(button.props.style).paddingBottom,
  ).toBeGreaterThanOrEqual(lineHeight * count.props.maxFontSizeMultiplier);
});

test('without a count the 44×44 button shows only its vertically centred icon', async () => {
  const host = await render(
    <ContentActionButton cornerCount={{}}>
      <Text>icon</Text>
    </ContentActionButton>,
  );
  const button = host.getByRole('button');

  expect(host.getByText('icon')).toBe(within(button).getByText('icon'));
  expect(button.parent?.children).toEqual([button]);
  expect(button).toHaveStyle({
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 0,
  });
  const { paddingTop, paddingBottom } = StyleSheet.flatten(button.props.style);
  expect(paddingTop).toBeUndefined();
  expect(paddingBottom).toBeUndefined();
});
