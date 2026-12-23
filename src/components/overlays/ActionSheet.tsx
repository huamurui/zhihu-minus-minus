import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { ActionIcon, type ActionIconName } from '@/components/ActionIcon';
import { BouncyButton } from '@/components/BouncyButton';
import { CollectionStarIcon } from '@/components/CollectionStarIcon';
import { SheetScrollView } from '@/components/overlays/SheetScrollView';
import { Text, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { ImpactFeedbackStyle, impactAsync } from '@/utils/haptics';
import { BottomSheet, type BottomSheetHandle } from './BottomSheet';

export interface ActionSheetOption {
  key: string;
  label: string;
  icon: ActionIconName;
  iconFamily?: 'ionicons' | 'collection-star';
  iconSolid?: boolean;
  onPress: () => unknown;
  destructive?: boolean;
  /** Set apart from the everyday actions above it, as destructive ones are. */
  separated?: boolean;
  color?: string;
  disabled?: boolean;
}

interface ActionSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  options: ActionSheetOption[];
  headerContent?: React.ReactNode;
  hapticFeedback?: boolean;
  actionContextKey?: string;
}

const isSetApart = (option: ActionSheetOption) =>
  option.separated || option.destructive;

export function ActionSheet({
  visible,
  onClose,
  title,
  subtitle,
  options,
  headerContent,
  hapticFeedback = true,
  actionContextKey,
}: ActionSheetProps) {
  const colorScheme = useColorScheme();
  const sheetRef = useRef<BottomSheetHandle>(null);
  const pendingAction = useRef<ActionSheetOption['onPress'] | null>(null);
  const actionScope = useMemo(
    () => ({ actionContextKey, visible }),
    [actionContextKey, visible],
  );
  const currentScope = useRef(actionScope);
  currentScope.current = actionScope;
  const mounted = useRef(true);

  useEffect(() => {
    if (currentScope.current !== actionScope) return;
    mounted.current = true;
    pendingAction.current = null;
    return () => {
      mounted.current = false;
      pendingAction.current = null;
    };
  }, [actionScope]);

  useEffect(() => {
    if (!visible) pendingAction.current = null;
    if (visible && hapticFeedback) {
      void impactAsync(ImpactFeedbackStyle.Medium);
    }
  }, [visible, hapticFeedback]);

  const handleClosed = () => {
    if (!mounted.current || currentScope.current !== actionScope) return;
    const action = pendingAction.current;
    pendingAction.current = null;
    onClose();
    if (action) void action();
  };

  const close = () => sheetRef.current?.close();

  const selectOption = (option: ActionSheetOption) => {
    if (!visible || option.disabled || pendingAction.current) return;
    pendingAction.current = option.onPress;
    close();
  };

  const dividerColor = Colors[colorScheme].divider;

  return (
    <BottomSheet
      key={actionContextKey}
      ref={sheetRef}
      visible={visible}
      onClose={handleClosed}
      title={title}
      subtitle={subtitle}
    >
      <SheetScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        {headerContent}
        {options.map((option, index) => {
          const labelColor = option.destructive
            ? Colors[colorScheme].danger
            : Colors[colorScheme].text;
          const iconColor = option.color || labelColor;

          return (
            <React.Fragment key={option.key}>
              {index > 0 &&
              isSetApart(option) &&
              !isSetApart(options[index - 1]) ? (
                <View
                  testID="action-sheet-divider"
                  style={[styles.divider, { backgroundColor: dividerColor }]}
                />
              ) : null}
              <BouncyButton
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ disabled: option.disabled }}
                disabled={option.disabled}
                onPress={() => selectOption(option)}
                style={[styles.option, option.disabled && styles.disabled]}
              >
                <View style={styles.optionIcon}>
                  {option.iconFamily === 'collection-star' ? (
                    <CollectionStarIcon
                      size={21}
                      color={iconColor}
                      filled={option.iconSolid === true}
                    />
                  ) : (
                    <ActionIcon
                      name={option.icon}
                      size={22}
                      color={iconColor}
                    />
                  )}
                </View>
                <Text style={[styles.optionLabel, { color: labelColor }]}>
                  {option.label}
                </Text>
              </BouncyButton>
            </React.Fragment>
          );
        })}
      </SheetScrollView>
      <View style={styles.footer}>
        <BouncyButton
          accessibilityRole="button"
          accessibilityLabel="取消"
          onPress={close}
          style={[
            styles.cancel,
            { backgroundColor: Colors[colorScheme].backgroundTertiary },
          ]}
        >
          <Text style={styles.cancelLabel}>取消</Text>
        </BouncyButton>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  body: {
    width: '100%',
    paddingHorizontal: 8,
  },
  option: {
    width: '100%',
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  optionIcon: {
    width: 24,
    alignItems: 'center',
    marginRight: 16,
    backgroundColor: 'transparent',
  },
  optionLabel: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  // 放在滚动区外面，选项多到要滚动时也一直看得到。
  footer: {
    width: '100%',
    paddingHorizontal: 20,
    paddingTop: 8,
    backgroundColor: 'transparent',
  },
  cancel: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLabel: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
    marginVertical: 6,
  },
  disabled: {
    opacity: 0.45,
  },
});
