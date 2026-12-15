import { Stack } from 'expo-router';
import type {
  NativeStackHeaderItemButton,
  NativeStackNavigationOptions,
} from 'expo-router/native-stack';
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
} from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const NativeBackContext = createContext(false);

export function nativeTitleWidth(width: number, fontScale: number) {
  const titleWidth = width - 128;
  return { titleWidth, fits: titleWidth >= 180 && fontScale <= 1.1 };
}

export function useNativeBackHeader() {
  const available = useContext(NativeBackContext);
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // UIKit centers titleView independently of the back button. Leave room on both sides.
  const { titleWidth, fits } = nativeTitleWidth(
    width - insets.left - insets.right,
    fontScale,
  );
  return {
    enabled: available && fits,
    titleWidth,
  };
}

export function nativeBackOptions(
  title: string,
  content: ReactNode,
  onMore?: () => void,
  showMore = false,
): NativeStackNavigationOptions {
  return {
    title,
    headerShown: true,
    headerTransparent: true,
    headerStyle: { backgroundColor: 'transparent' },
    headerTitle: () => content,
    // Leave headerLeft and menu policy to UIKit and Expo Router's removal guards.
    unstable_headerRightItems: () =>
      showMore
        ? [
            {
              type: 'button',
              identifier: 'detail-more',
              icon: { type: 'sfSymbol', name: 'ellipsis' },
              label: '更多操作',
              accessibilityLabel: '更多操作',
              disabled: !onMore,
              onPress: () => onMore?.(),
            },
          ]
        : [],
  };
}

/** Keep interactive controls in the navigation bar so it cannot intercept touches above them. */
export function StackHeaderRow({
  title,
  back,
  rightAction,
  children,
  gap = 8,
  height = 44,
  disabled = false,
}: {
  title: string;
  back: ReactNode;
  rightAction?: {
    native: NativeStackHeaderItemButton;
    fallback: ReactNode;
    adjacent?: ReactElement | null;
  };
  children: ReactNode;
  gap?: number;
  height?: number;
  disabled?: boolean;
}) {
  const { enabled, titleWidth } = useNativeBackHeader();
  if (!enabled || disabled) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false, title }} />
        {back}
        {children}
        {rightAction?.adjacent}
        {rightAction?.fallback}
      </>
    );
  }
  const adjacent = rightAction?.adjacent;
  const content = (
    <View
      style={{
        // Leave space for the additional control, including its pending state.
        width: adjacent ? titleWidth - 104 : titleWidth,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap,
      }}
    >
      {children}
    </View>
  );
  const options = nativeBackOptions(title, content);
  if (rightAction)
    options.unstable_headerRightItems = () =>
      adjacent
        ? [
            { type: 'custom', element: adjacent, hidesSharedBackground: true },
            rightAction.native,
          ]
        : [rightAction.native];
  return (
    <>
      <Stack.Screen options={options} />
      <View pointerEvents="none" style={{ height }} />
    </>
  );
}
