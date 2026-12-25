import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { BouncyButton } from '@/components/BouncyButton';
import { Icon, type IconName } from '@/components/icons/Icon';
import { BottomSheet } from '@/components/overlays/BottomSheet';
import { SheetCancelButton } from '@/components/overlays/SheetCancelButton';
import { SheetScrollView } from '@/components/overlays/SheetScrollView';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { iconSize } from '@/constants/iconSize';

const AVATAR_SIZE = 44;

interface AccountSheetProps {
  visible: boolean;
  onClose: () => void;
  accounts: readonly {
    me: { id: string; name: string; avatar_url?: string; headline?: string };
  }[];
  /** -1 是游客模式。 */
  activeIndex: number;
  /** 正在切换登录状态，先不接受别的操作。 */
  busy: boolean;
  onSwitch: (index: number) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}

function IconCircle({ name }: { name: IconName }) {
  const colors = Colors[useColorScheme()];
  return (
    <View
      style={[styles.avatar, { backgroundColor: colors.backgroundTertiary }]}
    >
      <Icon name={name} size={iconSize.action} color={colors.textSecondary} />
    </View>
  );
}

/** 一个可以切换过去的身份。正在用的那个有底色和对勾。 */
function IdentityRow({
  avatar,
  name,
  description,
  active,
  disabled,
  onPress,
  trailing,
}: {
  avatar: ReactNode;
  name: string;
  description: string;
  active: boolean;
  disabled: boolean;
  onPress: () => void;
  trailing?: ReactNode;
}) {
  const colors = Colors[useColorScheme()];
  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: active ? colors.primaryTransparent : 'transparent',
        },
      ]}
    >
      <BouncyButton
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ selected: active, disabled }}
        disabled={disabled}
        onPress={onPress}
        style={styles.identity}
      >
        {avatar}
        <View style={styles.texts}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text type="secondary" style={styles.description} numberOfLines={1}>
            {description}
          </Text>
        </View>
        {active ? (
          <Icon
            name="circle-check-filled"
            size={iconSize.action}
            color={colors.link}
          />
        ) : null}
      </BouncyButton>
      {trailing}
    </View>
  );
}

export function AccountSheet({
  visible,
  onClose,
  accounts,
  activeIndex,
  busy,
  onSwitch,
  onRemove,
  onAdd,
}: AccountSheetProps) {
  const colors = Colors[useColorScheme()];
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="切换账号"
      maxHeight="78%"
    >
      <SheetScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
      >
        {accounts.map(({ me }, index) => (
          <IdentityRow
            key={me.id}
            avatar={
              <StableAvatar
                uri={me.avatar_url}
                style={[
                  styles.avatar,
                  { backgroundColor: colors.backgroundTertiary },
                ]}
              />
            }
            name={me.name}
            description={me.headline || '知乎用户'}
            active={index === activeIndex}
            disabled={busy}
            onPress={() => onSwitch(index)}
            trailing={
              <BouncyButton
                accessibilityRole="button"
                accessibilityLabel={`移除账号「${me.name}」`}
                disabled={busy}
                onPress={() => onRemove(index)}
                style={styles.remove}
              >
                <Icon
                  name="trash"
                  size={iconSize.list}
                  color={colors.textTertiary}
                />
              </BouncyButton>
            }
          />
        ))}
        <IdentityRow
          avatar={<IconCircle name="user" />}
          name="游客模式"
          description="不登录，直接浏览"
          active={activeIndex === -1}
          disabled={busy}
          onPress={() => onSwitch(-1)}
        />
        <View style={[styles.divider, { backgroundColor: colors.divider }]} />
        <View style={styles.row}>
          <BouncyButton
            accessibilityRole="button"
            accessibilityLabel="添加账号"
            disabled={busy}
            onPress={onAdd}
            style={styles.identity}
          >
            <IconCircle name="plus" />
            <Text style={styles.add}>添加账号</Text>
          </BouncyButton>
        </View>
      </SheetScrollView>
      <SheetCancelButton onPress={onClose} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { width: '100%', paddingHorizontal: 8, gap: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    backgroundColor: 'transparent',
  },
  identity: {
    flex: 1,
    minHeight: 64,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, backgroundColor: 'transparent' },
  name: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  description: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  add: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '500' },
  remove: {
    width: 44,
    height: 44,
    marginRight: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
    marginVertical: 4,
  },
});
