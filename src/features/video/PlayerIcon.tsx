import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// 图形取自 Tabler Icons（MIT）。只有播放器和视频封面用得到，直接画，不占图标字体。
const FILLED = {
  play: [
    'M6 4v16a1 1 0 0 0 1.524 .852l13 -8a1 1 0 0 0 0 -1.704l-13 -8a1 1 0 0 0 -1.524 .852z',
  ],
  pause: [
    'M9 4h-2a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h2a2 2 0 0 0 2 -2v-12a2 2 0 0 0 -2 -2z',
    'M17 4h-2a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h2a2 2 0 0 0 2 -2v-12a2 2 0 0 0 -2 -2z',
  ],
} as const;

const OUTLINED = {
  back: ['M5 12l14 0', 'M5 12l6 6', 'M5 12l6 -6'],
  download: [
    'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2',
    'M7 11l5 5l5 -5',
    'M12 4l0 12',
  ],
  check: ['M5 12l5 5l10 -10'],
  replay: ['M19.95 11a8 8 0 1 0 -.5 4m.5 5v-5h-5'],
  maximize: [
    'M4 8v-2a2 2 0 0 1 2 -2h2',
    'M4 16v2a2 2 0 0 0 2 2h2',
    'M16 4h2a2 2 0 0 1 2 2v2',
    'M16 20h2a2 2 0 0 0 2 -2v-2',
  ],
  minimize: [
    'M15 19v-2a2 2 0 0 1 2 -2h2',
    'M15 5v2a2 2 0 0 0 2 2h2',
    'M5 15h2a2 2 0 0 1 2 2v2',
    'M5 9h2a2 2 0 0 0 2 -2v-2',
  ],
} as const;

export type PlayerIconName = keyof typeof FILLED | keyof typeof OUTLINED;

/** 装饰图形，说明写在外层按钮上。 */
export function PlayerIcon({
  name,
  size,
  color = '#ffffff',
}: {
  name: PlayerIconName;
  size: number;
  color?: ColorValue;
}) {
  const filled = name in FILLED;
  const paths = filled
    ? FILLED[name as keyof typeof FILLED]
    : OUTLINED[name as keyof typeof OUTLINED];
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? color : 'none'}
      stroke={filled ? 'none' : color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
    >
      {paths.map((path) => (
        <Path key={path} d={path} />
      ))}
    </Svg>
  );
}
