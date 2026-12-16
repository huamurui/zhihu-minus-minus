import { requireOptionalNativeModule } from 'expo';
import { TabBarExpandOnScrollUpNativeView } from '@/modules/tab-bar-expand';

// Builds made before this module was added keep the system behavior.
const available = requireOptionalNativeModule('TabBarExpand') != null;

/**
 * Brings the minimized system tab bar back as soon as a list in the same tab
 * bar controller is dragged back up, with UIKit's own animation.
 */
export function TabBarExpandOnScrollUp() {
  if (!available) return null;
  return (
    <TabBarExpandOnScrollUpNativeView
      pointerEvents="none"
      style={{ position: 'absolute', width: 0, height: 0 }}
    />
  );
}
