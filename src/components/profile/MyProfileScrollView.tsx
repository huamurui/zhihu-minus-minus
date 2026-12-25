import { BlurTargetView } from 'expo-blur';
import { type ComponentRef, type ReactNode, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icons/Icon';
import { ListRefreshControl } from '@/components/ListRefreshControl';
import { GlassNavigationButton } from '@/components/navigation/GlassNavigationButton';
import {
  MyProfileBackdrop,
  TAIL_HEIGHT,
} from '@/components/profile/MyProfileBackdrop';
import { useProfileAvatarInk } from '@/components/profile/ProfileAvatarBridge';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, useRuntimeThemeColors } from '@/components/Themed';
import { iconSize } from '@/constants/iconSize';
import { AndroidDisplayCutoutProbe } from '@/modules/display-cutout';
import { withAlpha } from '@/utils/colorContrast';
import { FLOATING_HEADER_GAP } from '@/utils/pullIndicator';

import {
  AVATAR_SIZE,
  AVATAR_TOP,
  COLLAPSE_DISTANCE,
  getMyProfileAvatarMotion,
  NAME_GAP,
} from './myProfileAvatarMotion';
import { useMyProfileCutout } from './useMyProfileCutout';

/** The title ends this far above the header's lower edge, or further. */
const TITLE_CLEARANCE = 10;

interface MyProfileScrollViewProps {
  nativeActions?: boolean;
  cutoutEnabled: boolean;
  name: string;
  avatarUri?: string;
  coverUrl?: string;
  loading: boolean;
  identityLabel: string;
  onOpenIdentity?: () => void;
  onOpenAccounts: () => void;
  onOpenSettings: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  children: ReactNode;
}

export function MyProfileScrollView({
  nativeActions = false,
  cutoutEnabled,
  name,
  avatarUri,
  coverUrl,
  loading,
  identityLabel,
  onOpenIdentity,
  onOpenAccounts,
  onOpenSettings,
  refreshing,
  onRefresh,
  children,
}: MyProfileScrollViewProps) {
  const insets = useSafeAreaInsets();
  const colors = useRuntimeThemeColors();
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const { cutout, probeAndroid, setAndroidCutout } = useMyProfileCutout(
    cutoutEnabled,
    viewport.width,
    insets.top,
  );
  // The scroll body mounts after the header. Supply the Android blur target
  // once its native view exists, and keep the header out of its own sample.
  const [body, setBody] = useState<ComponentRef<typeof View> | null>(null);
  const blurTarget = useMemo(() => ({ current: body }), [body]);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const progress = useDerivedValue(() =>
    Math.min(1, Math.max(0, scrollY.value / COLLAPSE_DISTANCE)),
  );
  const avatarMotion = useDerivedValue(() =>
    getMyProfileAvatarMotion(
      progress.value,
      viewport.width,
      insets.top,
      cutout,
    ),
  );
  useProfileAvatarInk(cutout ? avatarMotion : null);
  const avatarStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: avatarMotion.value.translateX },
      { translateY: avatarMotion.value.translateY },
      { scale: avatarMotion.value.scale },
    ],
  }));
  // The cover reaches the top of the screen: stretch it over the refresh gap.
  const pullOffset = useSharedValue(0);
  const headerHeight = useSharedValue(1);
  const headerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.max(0, scrollY.value - COLLAPSE_DISTANCE) }],
  }));
  // Once pinned, the header has content passing under it. Lower the backdrop
  // until its fade starts below the title instead of behind it.
  const backdropStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: Math.min(
          TAIL_HEIGHT - TITLE_CLEARANCE,
          Math.max(0, scrollY.value - COLLAPSE_DISTANCE),
        ),
      },
      { scale: 1 + pullOffset.value / headerHeight.value },
    ],
  }));
  const toolbarStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: progress.value * COLLAPSE_DISTANCE }],
  }));
  const titleStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: interpolate(
          progress.value,
          [0.46, 0.62, 0.88, 1],
          [1, 0.965, 0.74, 0.7],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  return (
    <View
      style={styles.scroll}
      onLayout={({ nativeEvent: { layout } }) =>
        setViewport({ width: layout.width, height: layout.height })
      }
    >
      {probeAndroid && (
        <AndroidDisplayCutoutProbe onChange={setAndroidCutout} />
      )}
      <Animated.ScrollView
        style={[
          styles.scroll,
          // The stretched cover is drawn above the scroll view.
          { backgroundColor: colors.background, overflow: 'visible' },
        ]}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={false}
        contentContainerStyle={{
          minHeight: viewport.height + COLLAPSE_DISTANCE,
          paddingBottom: insets.bottom + 80,
        }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <ListRefreshControl
            loading={loading}
            refreshing={refreshing}
            onRefresh={onRefresh}
            topInset={insets.top}
            gapAbove={FLOATING_HEADER_GAP}
            pullOffset={pullOffset}
          />
        }
      >
        <Animated.View
          style={[styles.header, headerStyle]}
          onLayout={({ nativeEvent }) => {
            headerHeight.value = Math.max(1, nativeEvent.layout.height);
          }}
        >
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.stretch, backdropStyle]}
          >
            <MyProfileBackdrop
              coverUrl={coverUrl}
              blurTarget={blurTarget}
              backgroundColor={colors.background}
            />
          </Animated.View>
          <Pressable
            accessibilityRole={onOpenIdentity ? 'button' : 'header'}
            accessibilityLabel={identityLabel}
            disabled={!onOpenIdentity}
            onPress={onOpenIdentity}
            style={[styles.identity, { paddingTop: insets.top + AVATAR_TOP }]}
          >
            <Animated.View
              style={[
                styles.avatar,
                avatarStyle,
                {
                  backgroundColor: colors.backgroundSecondary,
                  borderColor: colors.surface,
                },
              ]}
            >
              {loading ? (
                <ActivityIndicator color={colors.primary} />
              ) : avatarUri ? (
                <StableAvatar uri={avatarUri} style={styles.photo} />
              ) : (
                <Icon
                  name="user-filled"
                  size={54}
                  color={colors.textSecondary}
                />
              )}
            </Animated.View>
            <View
              style={[
                styles.titleRow,
                { paddingHorizontal: 66 + Math.max(insets.left, insets.right) },
              ]}
            >
              <Animated.View style={titleStyle}>
                <Text numberOfLines={1} style={styles.title}>
                  {name}
                </Text>
              </Animated.View>
            </View>
          </Pressable>
          {!nativeActions && (
            <Animated.View
              pointerEvents="box-none"
              style={[
                styles.actions,
                {
                  top: insets.top,
                  paddingLeft: insets.left + 12,
                  paddingRight: insets.right + 12,
                },
                toolbarStyle,
              ]}
            >
              <GlassNavigationButton
                size={44}
                accessibilityLabel="切换账号"
                onPress={onOpenAccounts}
                backgroundColor={withAlpha(colors.surface, 0.7)}
              >
                <Icon
                  name="users"
                  size={iconSize.bar}
                  color={colors.textSecondary}
                />
              </GlassNavigationButton>
              <GlassNavigationButton
                size={44}
                accessibilityLabel="设置"
                onPress={onOpenSettings}
                backgroundColor={withAlpha(colors.surface, 0.7)}
              >
                <Icon
                  name="settings"
                  size={iconSize.bar}
                  color={colors.textSecondary}
                />
              </GlassNavigationButton>
            </Animated.View>
          )}
        </Animated.View>
        <BlurTargetView ref={Platform.OS === 'android' ? setBody : undefined}>
          {children}
        </BlurTargetView>
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  stretch: { transformOrigin: 'bottom' },
  scroll: { flex: 1 },
  header: { zIndex: 1 },
  identity: { alignItems: 'center' },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: '100%', height: '100%', borderRadius: AVATAR_SIZE / 2 },
  titleRow: {
    marginTop: NAME_GAP,
    minHeight: 52,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  title: {
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '700',
    textAlign: 'center',
  },
  actions: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: COLLAPSE_DISTANCE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
