import { render, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { ContentActionButton } from '../src/components/ContentActionButton';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { createAnimatedComponent: (component: unknown) => component },
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: (read: () => object) => read(),
}));

test('the corner count stays outside the button without intercepting taps', async () => {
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
  expect(count).toHaveProp('numberOfLines', 1);
  expect(count).toHaveProp('adjustsFontSizeToFit', true);
  expect(button).toHaveStyle({
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  });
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
