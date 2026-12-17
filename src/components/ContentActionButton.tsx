import { cssInterop } from 'nativewind';
import { type ColorValue, StyleSheet } from 'react-native';
import {
  ActionIconCount,
  actionIconCountReservedHeight,
  hasActionIconCount,
} from '@/components/ActionIconCount';
import {
  BouncyButton,
  type BouncyButtonProps,
} from '@/components/BouncyButton';

/** Shared capsule feedback for controls in content action rows. */
export function ContentActionButton({
  accessibilityRole = 'button',
  cornerCount,
  style,
  ...props
}: BouncyButtonProps & {
  cornerCount?: { value?: number; color?: ColorValue };
}) {
  const button = (
    <BouncyButton
      {...props}
      accessibilityRole={accessibilityRole}
      style={[
        styles.button,
        cornerCount && styles.cornerButton,
        hasActionIconCount(cornerCount?.value) && styles.countSpace,
        style,
      ]}
    />
  );
  return cornerCount ? (
    <ActionIconCount count={cornerCount.value} color={cornerCount.color}>
      {button}
    </ActionIconCount>
  ) : (
    button
  );
}

cssInterop(ContentActionButton, { className: 'style' });

const styles = StyleSheet.create({
  button: {
    borderRadius: 99,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  cornerButton: {
    width: 44,
    height: 44,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  countSpace: {
    paddingBottom: actionIconCountReservedHeight,
  },
});
