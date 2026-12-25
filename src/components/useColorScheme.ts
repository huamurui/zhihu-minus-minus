import { selectThemePreferences } from '@/constants/theme';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useThemeStore } from '@/store/useThemeStore';

export const useColorScheme = () => {
  // Legacy Colors readers subscribe here so preference changes also rerender.
  useSettingsStore(selectThemePreferences);
  const isDark = useThemeStore((state) => state.isDark);
  return isDark ? 'dark' : 'light';
};
