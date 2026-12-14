import { requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

export const TabBarExpandOnScrollUpNativeView =
  requireNativeView<ViewProps>('TabBarExpand');
