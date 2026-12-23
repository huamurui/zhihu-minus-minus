import Ionicons from '@expo/vector-icons/Ionicons';
import CookieManager from '@preeternal/react-native-cookie-manager';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import React from 'react';
import { Alert } from 'react-native';
import { verifyZhihuSession } from '@/api/session';
import { getMe, getMemberWithFallback } from '@/api/zhihu';
import { AuthStorageNotice } from '@/components/AuthStorageNotice';
import { BouncyButton } from '@/components/BouncyButton';
import { ProfileStackActions } from '@/components/navigation/ProfileStackActions';
import { BottomSheet } from '@/components/overlays/BottomSheet';
import { SheetScrollView } from '@/components/overlays/SheetScrollView';
import { MyProfileScrollView } from '@/components/profile/MyProfileScrollView';
import { QueryErrorView } from '@/components/QueryErrorView';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, useThemeColor, View } from '@/components/Themed';
import { UnreadBadge } from '@/components/UnreadBadge';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { NativeGlassStackContext } from '@/features/adaptive-layout/NativeBackProvider';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useRefreshAction } from '@/hooks/useRefreshAction';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useVerificationStore } from '@/store/useVerificationStore';
import { persistAuthStateWithFeedback } from '@/utils/authPersistenceFeedback';
import {
  beginNativeLoginFlow,
  finishNativeLoginFlow,
  syncNativeSessionCookies,
} from '@/utils/authSession';
import { ImpactFeedbackStyle, impactAsync } from '@/utils/haptics';

interface ProfileScreenProps {
  isActive?: boolean;
  pagerSettled?: boolean;
}

export default function ProfileScreen({
  isActive = true,
  pagerSettled = true,
}: ProfileScreenProps) {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const accentColor = useThemeColor({}, 'link');
  const accentBgColor = useThemeColor({}, 'primaryTransparent');
  const { enablePrivateMessaging } = useSettingsStore();
  const {
    cookies,
    accounts,
    activeAccountIndex,
    switchAccount,
    removeAccount,
    logout,
  } = useAuthStore();

  const [accountModalVisible, setAccountModalVisible] = React.useState(false);
  const [sessionChanging, setSessionChanging] = React.useState(false);
  const sessionChangeInFlight = React.useRef(false);

  const {
    data: me,
    isLoading: isMeLoading,
    isError: isMeError,
    refetch: refetchMe,
  } = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const sessionVersion = getAuthSessionVersion();
      const fetchedMe = await getMe();
      const authState = useAuthStore.getState();
      // Complete the one-time SecureStore migration as a normal account once
      // the authenticated member payload is available.
      if (
        authState.cookies &&
        getAuthSessionVersion() === sessionVersion &&
        !authState.me
      ) {
        authState.addAccount(authState.cookies, fetchedMe);
      }
      return fetchedMe;
    },
    enabled: !!cookies,
  });

  const memberId = me?.url_token || me?.id;

  const { data: member, isError: isMemberError } = useQuery({
    queryKey: ['me-detail', memberId],
    queryFn: () => getMemberWithFallback(memberId as string),
    enabled: !!memberId,
  });

  const profile = member || me;

  const refreshProfile = React.useCallback(async () => {
    if (!cookies) return;
    const meResult = await refetchMe();
    const refreshedMemberId = meResult.data?.url_token || meResult.data?.id;
    if (!refreshedMemberId) return;
    try {
      await queryClient.fetchQuery({
        queryKey: ['me-detail', refreshedMemberId],
        queryFn: () => getMemberWithFallback(refreshedMemberId),
      });
    } catch {
      // The member query exposes its own retry UI below.
    }
  }, [cookies, queryClient, refetchMe]);
  const { refresh: pullToRefresh, refreshing } =
    useRefreshAction(refreshProfile);

  const unreadCount =
    (me?.default_notifications_count || 0) +
    (me?.follow_notifications_count || 0) +
    (me?.vote_thank_notifications_count || 0);

  const wasActive = React.useRef(isActive);
  React.useEffect(() => {
    if (isActive && !wasActive.current && cookies) {
      void refreshProfile();
    }
    wasActive.current = isActive;
  }, [cookies, isActive, refreshProfile]);

  const syncSessionWithFeedback = React.useCallback(
    async (targetCookies: string | null) => {
      try {
        await syncNativeSessionCookies(targetCookies);
      } catch {
        Alert.alert(
          '会话同步失败',
          '账号已经切换，但网页登录状态未能同步。请稍后重试或重新登录。',
        );
      }
    },
    [],
  );

  const performLogout = React.useCallback(async () => {
    if (sessionChangeInFlight.current) return;
    sessionChangeInFlight.current = true;
    setSessionChanging(true);
    useVerificationStore.getState().hide();

    const remainingAccounts = accounts.filter(
      (_, index) => index !== activeAccountIndex,
    );
    const nextCookies = remainingAccounts[0]?.cookies ?? null;

    logout();
    const session = getAuthSessionVersion();
    const nativeSession = syncSessionWithFeedback(nextCookies);
    queryClient.clear();
    setAccountModalVisible(false);
    try {
      await persistAuthStateWithFeedback();
      if (session !== getAuthSessionVersion()) return;
      await nativeSession;
      if (remainingAccounts.length === 0 && session === getAuthSessionVersion())
        router.replace('/login');
    } finally {
      sessionChangeInFlight.current = false;
      setSessionChanging(false);
    }
  }, [
    accounts,
    activeAccountIndex,
    logout,
    queryClient,
    router,
    syncSessionWithFeedback,
  ]);

  const handleLogout = () => {
    Alert.alert('退出登录', '确定要退出当前账号吗喵？', [
      { text: '取消', style: 'cancel' },
      {
        text: '确定退出',
        style: 'destructive',
        onPress: () => void performLogout(),
      },
    ]);
  };

  const handleSwitchAccount = async (index: number) => {
    if (index === activeAccountIndex || sessionChangeInFlight.current) return;

    void impactAsync(ImpactFeedbackStyle.Medium);
    useVerificationStore.getState().hide();
    sessionChangeInFlight.current = true;
    setSessionChanging(true);

    const targetCookies: string | null =
      index === -1 ? null : (accounts[index]?.cookies ?? null);
    if (index !== -1 && !targetCookies) {
      sessionChangeInFlight.current = false;
      setSessionChanging(false);
      return;
    }

    const startingSession = getAuthSessionVersion();
    const targetAccountId = accounts[index]?.me.id;
    let verifiedSession:
      | Awaited<ReturnType<typeof verifyZhihuSession>>
      | undefined;
    if (index !== -1) {
      try {
        verifiedSession = await verifyZhihuSession(targetCookies ?? '');
      } catch {
        if (startingSession === getAuthSessionVersion()) {
          Alert.alert('切换失败', '目标账号的登录信息已失效，请重新登录。');
        }
        sessionChangeInFlight.current = false;
        setSessionChanging(false);
        return;
      }
    }

    const currentAccount = useAuthStore.getState().accounts[index];
    if (
      startingSession !== getAuthSessionVersion() ||
      (index !== -1 && currentAccount?.me.id !== targetAccountId)
    ) {
      sessionChangeInFlight.current = false;
      setSessionChanging(false);
      return;
    }
    switchAccount(index, verifiedSession);
    const session = getAuthSessionVersion();
    const nativeSession = syncSessionWithFeedback(
      verifiedSession?.cookies ?? targetCookies,
    );
    queryClient.clear();
    setAccountModalVisible(false);
    try {
      await persistAuthStateWithFeedback();
      if (session !== getAuthSessionVersion()) return;
      await nativeSession;
    } finally {
      sessionChangeInFlight.current = false;
      setSessionChanging(false);
    }
  };

  const handleRemoveAccount = (index: number) => {
    const targetAccount = accounts[index];
    Alert.alert('移除账号', `确定要移除账号「${targetAccount.me?.name}」吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '确定移除',
        style: 'destructive',
        onPress: () => {
          if (index === activeAccountIndex) {
            void performLogout();
          } else {
            if (sessionChangeInFlight.current) return;
            removeAccount(index);
            void persistAuthStateWithFeedback();
          }
        },
      },
    ]);
  };

  const handleAddAccount = async () => {
    if (sessionChangeInFlight.current) return;
    sessionChangeInFlight.current = true;
    setSessionChanging(true);
    const session = getAuthSessionVersion();
    setAccountModalVisible(false);
    // Keep the current app account selected, but start the login WebView with
    // an empty native session. A successful login will write the new cookies.
    beginNativeLoginFlow();
    try {
      await CookieManager.clearAllStores();
      if (session === getAuthSessionVersion()) router.push('/login');
      else finishNativeLoginFlow();
    } catch {
      finishNativeLoginFlow();
      if (session === getAuthSessionVersion()) {
        Alert.alert('无法添加账号', '清理网页登录状态失败，请稍后重试。');
      }
    } finally {
      sessionChangeInFlight.current = false;
      setSessionChanging(false);
    }
  };

  const openIdentity = me
    ? () => router.push(`/user/${me.url_token || me.id}`)
    : cookies
      ? undefined
      : () => router.push('/login');
  const nativeActions = React.useContext(NativeGlassStackContext);
  const openAccounts = React.useCallback(
    () => setAccountModalVisible(true),
    [],
  );
  const openSettings = React.useCallback(
    () => router.push('/settings' as Href),
    [router],
  );

  return (
    <>
      {nativeActions && (
        <ProfileStackActions
          onOpenAccounts={openAccounts}
          onOpenSettings={openSettings}
        />
      )}
      <MyProfileScrollView
        nativeActions={nativeActions}
        cutoutEnabled={isActive && pagerSettled && !accountModalVisible}
        name={me?.name || (cookies ? '我的' : '点击登录')}
        avatarUri={me?.avatar_url}
        coverUrl={cookies && me ? member?.cover_url : undefined}
        loading={!!cookies && !me && isMeLoading}
        identityLabel={
          me ? `${me.name}，查看个人主页` : cookies ? '我的' : '点击登录'
        }
        onOpenIdentity={openIdentity}
        onOpenAccounts={openAccounts}
        onOpenSettings={openSettings}
        refreshing={refreshing}
        onRefresh={() => void pullToRefresh()}
      >
        <View className="px-5 pb-5">
          {me || !cookies ? (
            <Text
              type="secondary"
              className="text-[13px] text-center mb-5"
              numberOfLines={1}
              onPress={openIdentity}
            >
              {me
                ? me.headline || '点击查看个人主页'
                : '登录后开启更多精彩内容'}
            </Text>
          ) : isMeError ? (
            <QueryErrorView
              compact
              message="个人资料加载失败"
              onRetry={() => void refreshProfile()}
            />
          ) : null}

          {/* 数据战绩统计 */}
          <View className="flex-row justify-between px-2.5 bg-transparent">
            <StatItem
              count={profile?.answer_count}
              label="回答"
              onPress={() =>
                profile &&
                router.push(
                  `/user/${profile.url_token || profile.id}?tab=answers`,
                )
              }
            />
            <StatItem
              count={profile?.articles_count}
              label="文章"
              onPress={() =>
                profile &&
                router.push(
                  `/user/${profile.url_token || profile.id}?tab=articles`,
                )
              }
            />
            <StatItem
              count={member?.following_count}
              label="关注"
              onPress={() =>
                profile &&
                router.push(
                  `/user/${profile.url_token || profile.id}/following`,
                )
              }
            />
            <StatItem
              count={member?.follower_count}
              label="粉丝"
              onPress={() =>
                profile &&
                router.push(
                  `/user/${profile.url_token || profile.id}/followers`,
                )
              }
            />
          </View>
          {me && isMemberError ? (
            <BouncyButton
              className="items-center mt-3 bg-transparent"
              onPress={() => void refreshProfile()}
            >
              <Text type="secondary" className="text-xs">
                详细统计加载失败，点此重试
              </Text>
            </BouncyButton>
          ) : null}
        </View>

        <AuthStorageNotice />
        <MenuSection title="我的内容">
          <MenuItem
            icon="bookmark-outline"
            title="我的收藏"
            subtitle="整理和继续阅读收藏内容"
            color={Colors[colorScheme].warning}
            onPress={() => router.push('/collections')}
          />
          <MenuItem
            icon="time-outline"
            title="最近浏览"
            subtitle="找回最近看过的内容"
            color={accentColor}
            onPress={() => router.push('/history')}
          />
        </MenuSection>

        <MenuSection title="消息与账户">
          <MenuItem
            icon="notifications-outline"
            title="消息通知"
            subtitle="查看赞同、关注与系统消息"
            color={accentColor}
            onPress={() => router.push('/notifications')}
            right={
              unreadCount > 0 ? (
                <View className="flex-row items-center bg-transparent">
                  <UnreadBadge count={unreadCount} placement="inline" />
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={Colors[colorScheme].tabIconDefault}
                  />
                </View>
              ) : undefined
            }
          />
          {enablePrivateMessaging && (
            <MenuItem
              icon="chatbubbles-outline"
              title="我的私信"
              subtitle="查看与知乎用户的对话"
              color={Colors[colorScheme].success}
              onPress={() => router.push('/inbox')}
            />
          )}
          <MenuItem
            icon="people-outline"
            title="切换账号"
            subtitle="管理登录账号与游客模式"
            color={accentColor}
            onPress={openAccounts}
            right={
              <View className="flex-row items-center bg-transparent">
                <Text type="secondary" className="mr-1 text-[13px]">
                  {accounts.length} 个账号
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={Colors[colorScheme].tabIconDefault}
                />
              </View>
            }
          />
        </MenuSection>

        <MenuSection title="设置">
          <MenuItem
            icon="settings-outline"
            title="设置"
            subtitle="偏好、内容、功能与关于"
            color={accentColor}
            onPress={openSettings}
          />
          {__DEV__ && (
            <MenuItem
              icon="bug-outline"
              title="富文本测试案例（开发）"
              color={accentColor}
              onPress={() => router.push('/dev/rich-content' as Href)}
            />
          )}
        </MenuSection>

        {/* 退出登录按钮 */}
        {me && (
          <View
            type="surface"
            className="mt-5 mx-3 rounded-2xl overflow-hidden"
          >
            <BouncyButton
              className="py-3.5 items-center"
              onPress={handleLogout}
              disabled={sessionChanging}
            >
              <Text
                className="text-base font-medium"
                style={{ color: Colors[colorScheme].danger }}
              >
                退出账号
              </Text>
            </BouncyButton>
          </View>
        )}
      </MyProfileScrollView>

      <BottomSheet
        visible={accountModalVisible}
        onClose={() => setAccountModalVisible(false)}
        title="切换账号"
        maxHeight="78%"
      >
        <View className="px-5 flex-shrink bg-transparent">
          <SheetScrollView className="bg-transparent">
            {accounts.map((account, index) => (
              <View
                key={account.me.id}
                className="flex-row items-center bg-transparent"
              >
                <BouncyButton
                  onPress={() => handleSwitchAccount(index)}
                  disabled={sessionChanging}
                  className="flex-row items-center py-4 flex-1 border-b border-border bg-transparent"
                >
                  <StableAvatar
                    uri={account.me?.avatar_url}
                    className="w-12 h-12 rounded-full bg-surface-tertiary dark:bg-surface-tertiary-dark"
                  />
                  <View className="flex-1 ml-4 bg-transparent">
                    <View className="flex-row items-center bg-transparent">
                      <Text className="text-base font-bold">
                        {account.me?.name}
                      </Text>
                      {index === activeAccountIndex && (
                        <View
                          className="ml-2 px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: accentBgColor,
                          }}
                        >
                          <Text
                            className="text-[10px] font-bold"
                            style={{ color: accentColor }}
                          >
                            当前
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      type="secondary"
                      className="text-xs mt-1"
                      numberOfLines={1}
                    >
                      {account.me?.headline || '知乎用户'}
                    </Text>
                  </View>
                  {index === activeAccountIndex && (
                    <Ionicons
                      name="checkmark-circle"
                      size={22}
                      color={accentColor}
                    />
                  )}
                </BouncyButton>
                <BouncyButton
                  onPress={() => handleRemoveAccount(index)}
                  disabled={sessionChanging}
                  className="pl-4 py-4"
                >
                  <Ionicons
                    name="trash-outline"
                    size={20}
                    color={Colors[colorScheme].danger}
                  />
                </BouncyButton>
              </View>
            ))}

            {/* 游客模式 */}
            <View className="flex-row items-center bg-transparent">
              <BouncyButton
                onPress={() => handleSwitchAccount(-1)}
                disabled={sessionChanging}
                className="flex-row items-center py-4 flex-1 border-b border-border bg-transparent"
              >
                <View className="w-12 h-12 rounded-full bg-surface-tertiary justify-center items-center">
                  <Ionicons
                    name="person-outline"
                    size={24}
                    color={Colors[colorScheme].textSecondary}
                  />
                </View>
                <View className="flex-1 ml-4 bg-transparent">
                  <View className="flex-row items-center bg-transparent">
                    <Text className="text-base font-bold">
                      游客模式 (未登录)
                    </Text>
                    {activeAccountIndex === -1 && (
                      <View
                        className="ml-2 px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: accentBgColor,
                        }}
                      >
                        <Text
                          className="text-[10px] font-bold"
                          style={{ color: accentColor }}
                        >
                          当前
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    type="secondary"
                    className="text-xs mt-1"
                    numberOfLines={1}
                  >
                    不使用任何账号浏览
                  </Text>
                </View>
                {activeAccountIndex === -1 && (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={accentColor}
                  />
                )}
              </BouncyButton>
              <View className="pl-4 py-4">
                <Ionicons name="trash-outline" size={20} color="transparent" />
              </View>
            </View>

            <BouncyButton
              onPress={handleAddAccount}
              disabled={sessionChanging}
              className="flex-row items-center py-5 bg-transparent"
            >
              <View className="w-12 h-12 rounded-full bg-surface-tertiary justify-center items-center">
                <Ionicons
                  name="add"
                  size={28}
                  color={Colors[colorScheme].textSecondary}
                />
              </View>
              <Text className="text-base ml-4 font-medium">添加账号</Text>
            </BouncyButton>
          </SheetScrollView>

          <BouncyButton
            onPress={() => setAccountModalVisible(false)}
            className="mt-4 py-4 items-center bg-surface-tertiary rounded-2xl"
          >
            <Text className="text-base font-bold">取消</Text>
          </BouncyButton>
        </View>
      </BottomSheet>
    </>
  );
}

interface StatItemProps {
  /** Left out until it is known; a 0 would look like the real number. */
  count: number | undefined;
  label: string;
  onPress?: () => void;
}

function StatItem({ count, label, onPress }: StatItemProps) {
  return (
    <BouncyButton
      onPress={onPress}
      disabled={!onPress}
      className="align-center flex-1 bg-transparent"
    >
      <Text className="text-[18px] font-bold text-center">
        {count === undefined ? '–' : count}
      </Text>
      <Text type="secondary" className="text-xs mt-1 text-center">
        {label}
      </Text>
    </BouncyButton>
  );
}

interface MenuItemProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle?: string;
  color: string;
  right?: React.ReactNode;
  onPress: () => void;
}

function MenuItem({
  icon,
  title,
  subtitle,
  color,
  right,
  onPress,
}: MenuItemProps) {
  return (
    <BouncyButton
      onPress={onPress}
      className="flex-row items-center justify-between py-3.5 px-4"
    >
      <View className="flex-row items-center flex-1 bg-transparent">
        <View
          className="w-9 h-9 rounded-lg justify-center items-center"
          style={{ backgroundColor: `${color}15` }}
        >
          <Ionicons name={icon} size={20} color={color} />
        </View>
        <View className="flex-1 ml-3 bg-transparent">
          <Text className="text-base font-medium">{title}</Text>
          {subtitle ? (
            <Text type="secondary" className="text-xs mt-0.5" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {right ? (
        right
      ) : (
        <View className="flex-row items-center bg-transparent ml-2">
          <Ionicons
            name="chevron-forward"
            size={16}
            color={Colors.light.tabIconDefault}
          />
        </View>
      )}
    </BouncyButton>
  );
}

function MenuSection({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <View className="mt-5 bg-transparent">
      <Text
        type="secondary"
        className="text-xs uppercase tracking-wide mx-7 mb-2"
      >
        {title}
      </Text>
      <View type="surface" className="rounded-2xl mx-3 overflow-hidden">
        {children}
      </View>
    </View>
  );
}
