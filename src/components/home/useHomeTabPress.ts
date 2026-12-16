import { useNavigation } from 'expo-router';
import { useEffect } from 'react';

type TabEvents = {
  addListener: (event: 'tabPress', listener: () => void) => () => void;
};

export function useHomeTabPress(
  enabled: boolean,
  searching: boolean,
  setSearching: (value: boolean) => void,
  onReselect: () => void,
) {
  const navigation = useNavigation<TabEvents>();
  useEffect(() => {
    if (!enabled) return;
    return navigation.addListener('tabPress', () => {
      // The first tap dismisses search without scrolling or refreshing the feed.
      if (searching) setSearching(false);
      else onReselect();
    });
  }, [enabled, navigation, searching, setSearching, onReselect]);
}
