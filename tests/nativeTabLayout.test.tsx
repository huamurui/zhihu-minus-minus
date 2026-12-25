import { render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import NativeTabLayout, {
  getNativeTabMinimizeBehavior,
} from '../src/app/(tabs)/_layout.ios';
import { useSettingsStore } from '../src/store/useSettingsStore';

jest.mock('expo-router', () => ({
  Slot: () => {
    const { View } = require('react-native');
    return <View testID="slot" />;
  },
}));

jest.mock('expo-router/native-tabs', () => {
  const { View, Text } = require('react-native');
  const Trigger = (props: Record<string, unknown>) => (
    <View testID={`trigger-${props.name}`} {...props} />
  );
  Trigger.Label = (props: Record<string, unknown>) => <Text {...props} />;
  Trigger.Icon = (props: Record<string, unknown>) => <View {...props} />;
  return {
    NativeTabs: Object.assign(
      (props: Record<string, unknown>) => (
        <View testID="native-tabs" {...props} />
      ),
      { Trigger },
    ),
  };
});

describe('NativeTabLayout (iOS)', () => {
  const originalVersion = Platform.Version;

  const setPlatformVersion = (version: string | number) => {
    Object.defineProperty(Platform, 'Version', {
      value: version,
      configurable: true,
      writable: true,
    });
  };

  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
  });

  afterEach(() => {
    setPlatformVersion(originalVersion);
  });

  test.each([
    ['25.2.1', undefined],
    ['26', 'onScrollDown'],
    ['26.1', 'onScrollDown'],
    ['26.1.1', 'onScrollDown'],
  ] as const)(
    'resolves the native tab minimize behavior for iOS %s',
    (version, expected) => {
      expect(getNativeTabMinimizeBehavior(version)).toBe(expected);
    },
  );

  test('passes onScrollDown to NativeTabs on iOS 26.1.1', async () => {
    setPlatformVersion('26.1.1');
    useSettingsStore.setState({ useNativeIOSBottomTabs: true });

    const host = await render(<NativeTabLayout />);

    expect(host.getByTestId('native-tabs').props.minimizeBehavior).toBe(
      'onScrollDown',
    );
  });

  test('renders NativeTabs with disableScrollToTop on index trigger when enabled', async () => {
    useSettingsStore.setState({ useNativeIOSBottomTabs: true });
    const host = await render(<NativeTabLayout />);

    expect(host.getByTestId('native-tabs')).toBeTruthy();
    const indexTrigger = host.getByTestId('trigger-index');
    expect(indexTrigger.props.disableScrollToTop).toBe(true);
    expect(indexTrigger.props.disableAutomaticContentInsets).toBe(true);
    expect(host.getByTestId('trigger-profile')).toBeTruthy();
  });

  test('renders Slot fallback when useNativeIOSBottomTabs is false', async () => {
    useSettingsStore.setState({ useNativeIOSBottomTabs: false });
    const host = await render(<NativeTabLayout />);

    expect(host.getByTestId('slot')).toBeTruthy();
    expect(host.queryByTestId('native-tabs')).toBeNull();
  });
});
