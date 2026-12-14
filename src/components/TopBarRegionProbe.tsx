import type { TopBarRegion } from '@/modules/layout-region';

export interface TopBarRegionProbeProps {
  onChange: (region: TopBarRegion) => void;
}

/** Only iOS reports a top bar region; other platforms keep using safe-area insets. */
export function TopBarRegionProbe(_props: TopBarRegionProbeProps) {
  return null;
}
