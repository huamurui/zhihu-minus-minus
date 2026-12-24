import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useRef, useState } from 'react';
import {
  followMember,
  unfollowMember,
  type ZhihuMember,
  type ZhihuMemberListItem,
} from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import { FollowButton } from '@/components/FollowButton';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useAuthStore } from '@/store/useAuthStore';
import type { ZhihuBadge } from '@/types/zhihu';
import { formatCount } from '@/utils/formatCount';
import { showToast } from '@/utils/toast';
import { StableAvatar } from './StableAvatar';
import { Text, View } from './Themed';

export type UserCardMember = Omit<
  ZhihuMemberListItem,
  'id' | 'name' | 'headline'
> & {
  id: string;
  name: React.ReactNode;
  headline?: React.ReactNode;
};

interface UserCardProps {
  user: UserCardMember;
  invalidateQueryKeys?: readonly QueryKey[];
}

const UserCardComponent = ({
  user,
  invalidateQueryKeys = [],
}: UserCardProps) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const cookies = useAuthStore((state) => state.cookies);
  const [isFollowing, setIsFollowing] = useState(Boolean(user.is_following));
  const [followerCount, setFollowerCount] = useState(user.follower_count || 0);
  const identity = user.url_token || user.id;
  const currentIdentityRef = useRef(identity);
  currentIdentityRef.current = identity;
  const pendingTargetsRef = useRef(new Set<string>());
  const [pendingIdentity, setPendingIdentity] = useState<string | null>(null);
  const loading = pendingIdentity === identity;
  const colorScheme = useColorScheme();

  const borderColor = Colors[colorScheme].border;

  // biome-ignore lint/correctness/useExhaustiveDependencies: FlashList recycles the component; identity changes must reset derived state even when the visible counts happen to match.
  useEffect(() => {
    setIsFollowing(Boolean(user.is_following));
    setFollowerCount(user.follower_count || 0);
  }, [user.follower_count, user.id, user.is_following, user.url_token]);

  const handleFollow = async () => {
    if (pendingTargetsRef.current.has(identity)) return;
    if (!cookies) {
      router.push('/login');
      return;
    }
    const targetId = user.url_token || user.id;
    pendingTargetsRef.current.add(identity);
    setPendingIdentity(identity);
    try {
      const nextIsFollowing = !isFollowing;
      let nextFollowerCount = followerCount;
      if (isFollowing) {
        const data = await unfollowMember(targetId);
        nextFollowerCount =
          data.follower_count ?? Math.max(0, followerCount - 1);
      } else {
        const data = await followMember(targetId);
        nextFollowerCount = data.follower_count ?? followerCount + 1;
      }
      if (currentIdentityRef.current === identity) {
        setFollowerCount(nextFollowerCount);
        setIsFollowing(nextIsFollowing);
      }

      const memberIdentifiers = Array.from(
        new Set([String(user.id), user.url_token].filter(Boolean)),
      );
      for (const identifier of memberIdentifiers) {
        queryClient.setQueryData<ZhihuMember>(
          ['user-detail', identifier],
          (currentMember) =>
            currentMember
              ? {
                  ...currentMember,
                  is_following: nextIsFollowing,
                  follower_count: nextFollowerCount,
                }
              : currentMember,
        );
      }
      await Promise.all(
        invalidateQueryKeys.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey, exact: true }),
        ),
      );
    } catch {
      console.error('关注操作失败');
      showToast('操作失败，请稍后重试');
    } finally {
      pendingTargetsRef.current.delete(identity);
      setPendingIdentity((current) => (current === identity ? null : current));
    }
  };

  return (
    <BouncyButton
      className="flex-row items-center p-4 gap-3"
      style={{ borderBottomWidth: 0.5, borderBottomColor: borderColor }}
      onPress={() => router.push(`/user/${user.url_token || user.id}`)}
    >
      <StableAvatar uri={user.avatar_url} className="w-12 h-11 rounded-full" />
      <View className="flex-1 bg-transparent">
        <View className="flex-row items-center bg-transparent">
          <Text className="text-base font-semibold" numberOfLines={1}>
            {user.name}
          </Text>
          {user.badge?.find((b: ZhihuBadge) => b.type === 'best_answerer') && (
            <View
              className="ml-1.5 px-1 py-px rounded border-[0.5px]"
              style={{
                backgroundColor: Colors[colorScheme].badgeBackground,
                borderColor: Colors[colorScheme].badgeBorder,
              }}
            >
              <Text
                className="text-[10px] font-bold"
                style={{ color: Colors[colorScheme].badgeText }}
              >
                优秀回答者
              </Text>
            </View>
          )}
        </View>
        <Text type="secondary" className="text-[13px] mt-0.5" numberOfLines={1}>
          {user.headline || '这个用户很神秘喵'}
        </Text>
        <View className="flex-row mt-1 bg-transparent">
          <Text type="secondary" className="text-xs">
            {formatCount(followerCount)} 关注者
          </Text>
          <Text type="secondary" className="text-xs ml-3">
            {user.answer_count || 0} 回答
          </Text>
        </View>
      </View>
      <FollowButton
        tone="neutral"
        following={isFollowing}
        loading={loading}
        onPress={(event) => {
          event.stopPropagation();
          void handleFollow();
        }}
      />
    </BouncyButton>
  );
};

function areUserCardPropsEqual(
  previous: Readonly<UserCardProps>,
  next: Readonly<UserCardProps>,
): boolean {
  const previousUser = previous.user;
  const nextUser = next.user;
  if (
    previousUser.id !== nextUser.id ||
    previousUser.url_token !== nextUser.url_token ||
    previousUser.name !== nextUser.name ||
    previousUser.avatar_url !== nextUser.avatar_url ||
    previousUser.headline !== nextUser.headline ||
    previousUser.is_following !== nextUser.is_following ||
    previousUser.follower_count !== nextUser.follower_count ||
    previousUser.answer_count !== nextUser.answer_count
  ) {
    return false;
  }

  const previousBestAnswerer = previousUser.badge?.some(
    (badge: ZhihuBadge) => badge.type === 'best_answerer',
  );
  const nextBestAnswerer = nextUser.badge?.some(
    (badge: ZhihuBadge) => badge.type === 'best_answerer',
  );
  if (previousBestAnswerer !== nextBestAnswerer) return false;

  return (
    JSON.stringify(previous.invalidateQueryKeys) ===
    JSON.stringify(next.invalidateQueryKeys)
  );
}

export const UserCard = React.memo(UserCardComponent, areUserCardPropsEqual);
UserCard.displayName = 'UserCard';
