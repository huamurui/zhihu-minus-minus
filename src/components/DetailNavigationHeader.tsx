import { Stack } from 'expo-router';
import { StyleSheet } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BouncyButton } from '@/components/BouncyButton';
import { MoreActionsButton } from '@/components/MoreActionsButton';
import { GlassNavigationButton } from '@/components/navigation/GlassNavigationButton';
import {
  nativeBackOptions,
  useNativeBackHeader,
} from '@/components/navigation/StackHeaderRow';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, useThemeColor, View } from '@/components/Themed';
import { PaneReadingToggle } from '@/features/adaptive-layout/PaneReadingToggle';

import {
  DETAIL_NAVIGATION_HEIGHT,
  useDetailNavigationHeight,
} from '@/hooks/useDetailNavigationHeight';

export { DETAIL_NAVIGATION_HEIGHT, useDetailNavigationHeight };

const DIVIDER_WIDTH = StyleSheet.hairlineWidth;
/** 作者一行量出高度之前的估计值。 */
const AUTHOR_ROW_HEIGHT = 20;
const VISIBLE = {
  pointerEvents: 'box-none',
  accessibilityElementsHidden: false,
  importantForAccessibility: 'auto',
} as const;

interface DetailNavigationHeaderProps {
  /** Opt reading routes into native stack actions when the compact title fits. */
  screenTitle?: string;
  title: string;
  collapsed: boolean;
  progress?: SharedValue<number>;
  onBack: () => void;
  onTitlePress?: () => void;
  onMore?: () => void;
  moreAlwaysVisible?: boolean;
  /** Keep both actions legible over an answer while its compact title is hidden. */
  floatingActions?: boolean;
  /**
   * 标题一直显示在顶栏里，正文不再另放标题。顶栏随之保持不透明，内容不会从按钮
   * 下面穿过；作者一行仍在滑过正文里的作者后出现。原生顶栏不支持，按普通方式显示。
   */
  pinnedTitle?: boolean;
  /** 正文滚动的距离。标题固定时，正文一滑到顶栏下面就显示分隔线。 */
  scrollOffset?: SharedValue<number>;
  author?: {
    name: string;
    avatarUrl?: string | null;
    onPress: () => void;
  };
  testID?: string;
}

/** Stable navigation geometry shared by question and answer reading screens. */
export function DetailNavigationHeader({
  screenTitle,
  title,
  collapsed,
  progress,
  onBack,
  onTitlePress,
  onMore,
  moreAlwaysVisible = false,
  floatingActions = false,
  pinnedTitle = false,
  scrollOffset,
  author,
  testID,
}: DetailNavigationHeaderProps) {
  const insets = useSafeAreaInsets();
  const navigationHeight = useDetailNavigationHeight();
  const { enabled, titleWidth } = useNativeBackHeader();
  const nativeHeader =
    screenTitle && enabled && navigationHeight === DETAIL_NAVIGATION_HEIGHT;
  const pinned = pinnedTitle && !nativeHeader;
  const authorHeight = useSharedValue(AUTHOR_ROW_HEIGHT);
  const background = useThemeColor({}, 'backgroundSecondary');
  const buttonBackground = useThemeColor({}, 'controlBackground');
  const foreground = useThemeColor({}, 'textSecondary');
  const divider = useThemeColor({}, 'divider');
  const shadow = useThemeColor({}, 'shadow');
  const surfaceStyle = useAnimatedStyle(() => {
    const appearance = progress ? progress.value : collapsed ? 1 : 0;
    const height = insets.top + navigationHeight;
    return {
      opacity: pinned ? 1 : appearance,
      height: pinned ? height : height * (0.75 + appearance * 0.25),
      shadowOpacity: appearance * 0.06,
      borderBottomWidth:
        pinned && (scrollOffset ? scrollOffset.value : appearance) <= 0
          ? 0
          : DIVIDER_WIDTH,
    };
  }, [progress, collapsed, insets.top, navigationHeight, pinned, scrollOffset]);
  const hasAuthor = Boolean(author);
  const contentStyle = useAnimatedStyle(() => {
    const appearance = progress ? progress.value : collapsed ? 1 : 0;
    return {
      opacity: appearance,
      transform: [{ translateY: (1 - appearance) * 6 }],
    };
  }, [progress, collapsed]);

  const titleStyle = useAnimatedStyle(() => {
    if (!pinned || !hasAuthor) return {};
    // 作者还没出现时，标题下移半行，单独居中。
    const appearance = progress ? progress.value : collapsed ? 1 : 0;
    return {
      transform: [{ translateY: ((1 - appearance) * authorHeight.value) / 2 }],
    };
  }, [progress, collapsed, pinned, hasAuthor, authorHeight]);

  const surface = (
    <Animated.View
      testID={testID ? `${testID}-surface` : undefined}
      pointerEvents="none"
      accessible={false}
      style={[
        styles.surface,
        {
          backgroundColor: background,
          borderBottomColor: divider,
          shadowColor: shadow,
        },
        nativeHeader && styles.nativeSurface,
        surfaceStyle,
      ]}
    />
  );

  // 只有顶栏展开后才出现的内容，出现前不能点，也不被读屏读到。
  const revealed = {
    pointerEvents: collapsed ? 'box-none' : 'none',
    accessibilityElementsHidden: !collapsed,
    importantForAccessibility: collapsed ? 'auto' : 'no-hide-descendants',
  } as const;

  const center = (
    <Animated.View
      {...(pinned ? VISIBLE : revealed)}
      style={[
        nativeHeader ? { width: titleWidth } : styles.center,
        pinned ? undefined : contentStyle,
      ]}
    >
      <Animated.View style={titleStyle}>
        <BouncyButton
          accessibilityRole="button"
          accessibilityLabel={title}
          onPress={onTitlePress}
          disabled={!onTitlePress}
          style={styles.titleButton}
        >
          <Text
            numberOfLines={1}
            style={[styles.title, pinned && styles.pinnedTitle]}
          >
            {title}
          </Text>
        </BouncyButton>
      </Animated.View>
      {author ? (
        <Animated.View
          {...(pinned ? revealed : VISIBLE)}
          onLayout={({ nativeEvent }) => {
            authorHeight.value = nativeEvent.layout.height;
          }}
          style={pinned ? contentStyle : undefined}
        >
          <BouncyButton
            accessibilityRole="button"
            accessibilityLabel={`查看 ${author.name} 的主页`}
            onPress={author.onPress}
            style={styles.author}
          >
            <StableAvatar uri={author.avatarUrl} style={styles.avatar} />
            <Text type="secondary" numberOfLines={1} style={styles.authorName}>
              {author.name}
            </Text>
          </BouncyButton>
        </Animated.View>
      ) : null}
    </Animated.View>
  );

  if (nativeHeader) {
    return (
      <>
        <Stack.Screen
          options={nativeBackOptions(
            title || screenTitle,
            center,
            onMore,
            floatingActions || !!onMore,
          )}
        />
        {surface}
      </>
    );
  }

  return (
    <View
      testID={testID}
      pointerEvents="box-none"
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          backgroundColor: 'transparent',
        },
      ]}
    >
      {screenTitle ? (
        <Stack.Screen options={{ headerShown: false, title: screenTitle }} />
      ) : null}
      {surface}
      <View
        testID={testID ? `${testID}-row` : undefined}
        pointerEvents="box-none"
        style={[styles.row, { height: navigationHeight }]}
      >
        <GlassNavigationButton
          icon="back"
          accessibilityLabel="返回"
          onPress={onBack}
          size={40}
          color={foreground}
          backgroundColor={
            floatingActions && !pinned ? buttonBackground : undefined
          }
        />
        <PaneReadingToggle color={foreground} />
        {center}
        {floatingActions ? (
          <GlassNavigationButton
            icon="more"
            accessibilityLabel="更多操作"
            onPress={() => onMore?.()}
            disabled={!onMore}
            color={foreground}
            size={44}
            backgroundColor={pinned ? undefined : buttonBackground}
          />
        ) : onMore ? (
          <Animated.View
            pointerEvents={collapsed || moreAlwaysVisible ? 'box-none' : 'none'}
            accessibilityElementsHidden={!collapsed && !moreAlwaysVisible}
            importantForAccessibility={
              collapsed || moreAlwaysVisible ? 'auto' : 'no-hide-descendants'
            }
            style={moreAlwaysVisible ? undefined : contentStyle}
          >
            <MoreActionsButton onPress={onMore} color={foreground} />
          </Animated.View>
        ) : (
          <View pointerEvents="none" style={styles.iconButton} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 50,
  },
  nativeSurface: { zIndex: 50 },
  surface: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    borderBottomWidth: DIVIDER_WIDTH,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
  },
  row: {
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 22,
  },
  center: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    // 左边按钮 40、右边 44，补齐后标题正好在屏幕中间，两边各空出 60。
    paddingLeft: 12,
    paddingRight: 8,
  },
  titleButton: { alignSelf: 'stretch' },
  title: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    textAlign: 'center',
  },
  pinnedTitle: { fontSize: 16, lineHeight: 22 },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: '100%',
    gap: 5,
    paddingTop: 2,
  },
  avatar: { width: 18, height: 18, borderRadius: 9 },
  authorName: { flexShrink: 1, fontSize: 12, lineHeight: 18 },
});
