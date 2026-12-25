import { IsWithinNativeNavigator } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { createContext, type PropsWithChildren, useContext } from 'react';
import { NativeBackContext } from '@/components/navigation/StackHeaderRow';
import { useIsLiquidGlassActive } from '@/components/surfaces/FloatingSurface';

export const NativeGlassStackContext = createContext(false);

export function NativeBackProvider({
  children,
  routeKey,
}: PropsWithChildren<{ routeKey: string }>) {
  const native = useContext(IsWithinNativeNavigator);
  const glass = useIsLiquidGlassActive();
  // A parent navigator can go back even when this screen has no preceding UIKit item.
  const hasPrevious = useNavigationState(
    (state) => state.routes.findIndex((route) => route.key === routeKey) > 0,
  );
  return (
    <NativeGlassStackContext.Provider value={native && glass}>
      <NativeBackContext.Provider value={native && glass && hasPrevious}>
        {children}
      </NativeBackContext.Provider>
    </NativeGlassStackContext.Provider>
  );
}
