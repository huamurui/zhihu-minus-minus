import { useNavigation } from 'expo-router';
import type {
  NativeStackHeaderItemButton,
  NativeStackNavigationProp,
} from 'expo-router/native-stack';
import { useNavigationState } from 'expo-router/react-navigation';
import { useLayoutEffect } from 'react';
import { View } from 'react-native';

export const PROFILE_TRAILING_ACTION = 'profile-trailing-action';

export function collectionAddItem(
  onPress?: () => void,
): NativeStackHeaderItemButton {
  return {
    type: 'button',
    identifier: PROFILE_TRAILING_ACTION,
    icon: { type: 'sfSymbol', name: 'plus' },
    label: '新建收藏夹',
    accessibilityLabel: '新建收藏夹',
    disabled: !onPress,
    onPress: () => onPress?.(),
  };
}

export function profileSearchItem(
  onPress?: () => void,
): NativeStackHeaderItemButton {
  return {
    type: 'button',
    identifier: 'profile-search',
    icon: { type: 'sfSymbol', name: 'magnifyingglass' },
    label: '搜索此用户的创作',
    accessibilityLabel: '搜索此用户的创作',
    disabled: !onPress,
    onPress: () => onPress?.(),
  };
}

export function ProfileStackActions({
  onOpenAccounts,
  onOpenSettings,
}: {
  onOpenAccounts: () => void;
  onOpenSettings: () => void;
}) {
  const stack =
    useNavigation().getParent<
      NativeStackNavigationProp<{ '(tabs)': undefined }>
    >();
  // Pushing a detail blurs this tab but doesn't change the selected tab.
  // Keep the source items alive throughout push, interactive pop and cancellation.
  const selected = useNavigationState(
    (state) => state.routes[state.index]?.name === 'profile',
  );
  useLayoutEffect(() => {
    if (!selected || !stack) return;
    stack.setOptions({
      title: '我的',
      headerShown: true,
      headerTransparent: true,
      headerStyle: { backgroundColor: 'transparent' },
      headerTitle: () => <View />,
      unstable_headerLeftItems: () => [
        {
          type: 'button',
          icon: { type: 'sfSymbol', name: 'person.2' },
          label: '切换账号',
          accessibilityLabel: '切换账号',
          onPress: onOpenAccounts,
        },
      ],
      unstable_headerRightItems: () => [
        {
          type: 'button',
          identifier: PROFILE_TRAILING_ACTION,
          icon: { type: 'sfSymbol', name: 'gearshape' },
          label: '设置',
          accessibilityLabel: '设置',
          onPress: onOpenSettings,
        },
      ],
    });
    return () =>
      stack.setOptions({
        title: '知乎',
        headerShown: false,
        headerTransparent: undefined,
        headerStyle: undefined,
        headerTitle: undefined,
        unstable_headerLeftItems: undefined,
        unstable_headerRightItems: undefined,
      });
  }, [selected, stack, onOpenAccounts, onOpenSettings]);
  return null;
}
