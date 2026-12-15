import { useNavigation } from 'expo-router';
import type { NativeStackNavigationProp } from 'expo-router/native-stack';
import {
  HeaderHeightContext,
  useNavigationState,
} from 'expo-router/react-navigation';
import { useCallback, useContext, useLayoutEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';
import { useThemeColor } from '@/components/Themed';
import { SearchContent } from '@/features/search/SearchContent';
import { useSearchInput } from '@/features/search/useSearchInput';
import {
  GlassTopNavigation,
  type GlassTopNavigationProps,
  homeSectionsWidth,
} from './GlassTopNavigation';

interface Props {
  sections: GlassTopNavigationProps;
  width: number;
  active: boolean;
  setActive: (active: boolean) => void;
}

export function NativeHomeNavigation({
  sections,
  width,
  active,
  setActive,
}: Props) {
  const stack =
    useNavigation().getParent<
      NativeStackNavigationProp<{ '(tabs)': undefined }>
    >();
  const selected = useNavigationState(
    (state) => state.routes[state.index]?.name === 'index',
  );
  const field = useRef<SearchBarCommands>(null);
  const editing = useRef(false);
  const { query, submittedQuery, change, submit } = useSearchInput();
  const headerHeight = useContext(HeaderHeightContext);
  const backgroundColor = useThemeColor({}, 'background');
  const { insets, tabs } = sections;
  const available = width - insets.left - insets.right;
  const trackWidth = homeSectionsWidth(tabs.length, available);
  const wide = available >= 660;

  const cancel = useCallback(() => {
    editing.current = false;
    change('');
    setActive(false);
  }, [change, setActive]);
  // A Home reselect closes the overlay from outside UISearchController.
  // Clear both sources even if UIKit omits its cancel delegate callback.
  const wasActive = useRef(false);
  useLayoutEffect(() => {
    if (wasActive.current && !active) {
      editing.current = false;
      change('');
      field.current?.cancelSearch();
    }
    wasActive.current = active;
  }, [active, change]);

  const search = useCallback(
    (value: string) => {
      const term = value.trim();
      if (!term) return;
      // The blur caused by submitting should leave the results visible.
      editing.current = false;
      field.current?.setText(term);
      field.current?.blur();
      submit(term);
    },
    [submit],
  );

  // The tab owns the parent stack's header until another tab is selected.
  // Pushing a result must leave its search session and the underlying pager intact.
  useLayoutEffect(() => {
    if (!selected || !stack) return;
    return () => {
      stack.setOptions({
        headerShown: false,
        headerTitle: undefined,
        headerTransparent: undefined,
        headerStyle: undefined,
        unstable_headerLeftItems: undefined,
        headerSearchBarOptions: undefined,
      });
      cancel();
    };
  }, [stack, selected, cancel]);

  useLayoutEffect(() => {
    if (!selected || !stack) return;
    stack.setOptions({
      headerShown: true,
      headerTransparent: true,
      headerStyle: { backgroundColor: 'transparent' },
      headerTitle: () => <View />,
      unstable_headerLeftItems: () =>
        active
          ? submittedQuery
            ? [
                {
                  type: 'button',
                  label: '退出搜索',
                  accessibilityLabel: '退出搜索',
                  icon: { type: 'sfSymbol', name: 'chevron.backward' },
                  onPress: cancel,
                },
              ]
            : []
          : [
              {
                type: 'custom',
                hidesSharedBackground: true,
                element: (
                  <GlassTopNavigation
                    {...sections}
                    embeddedWidth={trackWidth}
                  />
                ),
              },
            ],
      headerSearchBarOptions: {
        ref: field,
        placeholder: '搜索知乎内容',
        placement: wide ? 'integrated' : 'integratedButton',
        allowToolbarIntegration: false,
        hideWhenScrolling: false,
        hideNavigationBar: false,
        obscureBackground: false,
        autoCapitalize: 'none',
        onFocus: () => {
          editing.current = true;
          setActive(true);
        },
        onBlur: () => {
          if (editing.current) cancel();
        },
        onChangeText: ({ nativeEvent }) => change(nativeEvent.text),
        onSearchButtonPress: ({ nativeEvent }) => search(nativeEvent.text),
        onCancelButtonPress: cancel,
      },
    });
  }, [
    stack,
    selected,
    active,
    submittedQuery,
    sections,
    trackWidth,
    wide,
    change,
    search,
    cancel,
    setActive,
  ]);

  if (!active || !selected) return null;
  return (
    <View
      onAccessibilityEscape={cancel}
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor, paddingTop: headerHeight || insets.top + 56 },
      ]}
    >
      <SearchContent
        query={query}
        submittedQuery={submittedQuery}
        onSubmit={search}
      />
    </View>
  );
}
