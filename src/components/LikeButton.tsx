import { useQueryClient } from '@tanstack/react-query';
import { memo, type ReactNode, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type ColorValue,
  type GestureResponderEvent,
} from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  getVoteSuccessMessage,
  type VoteContentType,
  voteContent,
} from '@/api/zhihu';
import { updateContentInteractionCaches } from '@/utils/contentCache';
import { showToast } from '@/utils/toast';
import { getZhihuErrorMessage } from '@/utils/zhihuError';
import { BouncyButton } from './BouncyButton';
import { useContentActionBarColor } from './ContentActionBarColor';
import { Text, useThemeColor } from './Themed';
import { VoteTriangle } from './VoteTriangle';

/** A parent can own the request when several controls vote on the same card. */
export interface VoteAction {
  pending: boolean;
  onPress: () => void;
}

const VOTE_ICON_SIZE = { default: 18, minimal: 24, segmented: 15, ghost: 16 };

/** 信息流换卡片时多半只有数字变化，带动画的图标层不跟着重渲染。 */
const VoteMark = memo(function VoteMark({
  active,
  color,
  scale,
  shrink,
  size,
  children,
}: {
  active: boolean;
  color: ColorValue;
  scale: SharedValue<number>;
  shrink: boolean;
  size: number;
  children: ReactNode;
}) {
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return (
    <Animated.View
      style={[
        animatedStyle,
        { flexDirection: 'row', alignItems: 'center' },
        shrink && { flexShrink: 1, minWidth: 0 },
      ]}
    >
      <VoteTriangle active={active} color={color} direction="up" size={size} />
      {children}
    </Animated.View>
  );
});

export const LikeButton = ({
  id,
  count: initialCount,
  voted: initialVoted = 0,
  type = 'answers',
  variant = 'default',
  allowCountShrink = false,
  onVoteChange,
  voteAction,
}: {
  id: string | number;
  count: number | string;
  voted?: number;
  type?: VoteContentType;
  variant?: 'default' | 'ghost' | 'minimal' | 'segmented';
  allowCountShrink?: boolean;
  onVoteChange?: (voted: number, count: number) => void;
  voteAction?: VoteAction;
}) => {
  const [localVoted, setVoted] = useState(initialVoted);
  const [localCount, setCount] = useState(initialCount);
  // With a voteAction the parent owns the result, so there is nothing to sync.
  const voted = voteAction ? initialVoted : localVoted;
  const count = voteAction ? initialCount : localCount;
  const identity = `${type}:${id}`;
  const currentIdentityRef = useRef(identity);
  currentIdentityRef.current = identity;
  const pendingTargetsRef = useRef(new Set<string>());
  const [pendingIdentity, setPendingIdentity] = useState<string | null>(null);
  const loading = voteAction?.pending ?? pendingIdentity === identity;
  const queryClient = useQueryClient();
  const scale = useSharedValue(1);
  const primaryColor = useThemeColor({}, 'primary');
  const onPrimary = useThemeColor({}, 'onPrimary');
  const borderColor = useThemeColor({}, 'border');
  const mutedColor = useThemeColor({}, 'textSecondary');

  // A recycled FlashList cell resets local reaction state while rendering, even
  // when the next item has equal initial values; see FeedCard for why this is
  // not an effect.
  const [synced, setSynced] = useState({
    identity,
    initialCount,
    initialVoted,
  });
  if (
    !voteAction &&
    (synced.identity !== identity ||
      synced.initialCount !== initialCount ||
      synced.initialVoted !== initialVoted)
  ) {
    setSynced({ identity, initialCount, initialVoted });
    setCount(initialCount);
    setVoted(initialVoted);
  }

  const isUpvoted = voted === 1;
  const themeForegroundColor =
    variant === 'default'
      ? isUpvoted
        ? onPrimary
        : primaryColor
      : isUpvoted
        ? primaryColor
        : mutedColor;
  const foregroundColor = useContentActionBarColor(themeForegroundColor);

  const handlePress = async (event: GestureResponderEvent) => {
    if (voteAction) event?.stopPropagation();
    if (loading || pendingTargetsRef.current.has(identity)) return;

    scale.value = withSequence(
      withTiming(1.4, { duration: 100 }),
      withSpring(1),
    );
    if (voteAction) {
      voteAction.onPress();
      return;
    }
    pendingTargetsRef.current.add(identity);

    const nextVoted = isUpvoted ? 0 : 1;

    setPendingIdentity(identity);
    try {
      const voteType =
        type === 'pins'
          ? nextVoted === 1
            ? 'like'
            : 'unlike'
          : nextVoted === 1
            ? 'up'
            : 'neutral';

      const result = await voteContent(id, type, voteType);
      const resolvedCount =
        result.voteCount ??
        (typeof count === 'number'
          ? Math.max(
              0,
              count + Number(result.voted === 1) - Number(voted === 1),
            )
          : undefined);

      const isCurrent = currentIdentityRef.current === identity;
      if (isCurrent) setVoted(result.voted);
      // 响应计数优先；接口未返回计数时才按最终状态计算差值。
      if (resolvedCount !== undefined) {
        if (isCurrent) {
          setCount(resolvedCount);
          onVoteChange?.(result.voted, resolvedCount);
        }

        if (type !== 'comments') {
          updateContentInteractionCaches(queryClient, {
            type,
            id,
            voted: result.voted,
            voteCount: resolvedCount,
          });
        }
      } else if (type !== 'comments') {
        updateContentInteractionCaches(queryClient, {
          type,
          id,
          voted: result.voted,
        });
      }
      showToast(getVoteSuccessMessage(type, voted, result.voted));
    } catch (error: unknown) {
      showToast(getZhihuErrorMessage(error));
    } finally {
      pendingTargetsRef.current.delete(identity);
      setPendingIdentity((current) => (current === identity ? null : current));
    }
  };

  return (
    <BouncyButton
      hapticFeedback
      accessibilityRole="button"
      accessibilityLabel={
        allowCountShrink
          ? `${isUpvoted ? '取消赞同' : '赞同'}，${count}`
          : undefined
      }
      accessibilityState={{
        busy: loading,
        selected: isUpvoted,
        disabled: loading,
      }}
      onPress={handlePress}
      disabled={voteAction ? undefined : loading}
      className={
        variant === 'default'
          ? 'flex-row items-center px-2 py-1.5 rounded-md'
          : variant === 'ghost'
            ? 'flex-row items-center bg-transparent py-1 px-1 rounded-full'
            : variant === 'segmented'
              ? 'flex-row items-center justify-center bg-transparent py-1.5 px-3'
              : 'flex-row items-center justify-center bg-transparent px-1.5 py-1 rounded-full'
      }
      style={[
        allowCountShrink && { flexShrink: 1, minWidth: 0 },
        variant === 'default' && {
          backgroundColor: isUpvoted ? primaryColor : borderColor,
        },
        (variant === 'ghost' || variant === 'minimal') && {
          borderRadius: 99,
        },
        // The segmented capsule clips both halves to its shared outline.
        variant === 'segmented' && { height: '100%', borderRadius: 0 },
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={foregroundColor}
          style={{ marginRight: 4 }}
        />
      ) : (
        <VoteMark
          active={isUpvoted}
          color={foregroundColor}
          scale={scale}
          shrink={allowCountShrink}
          size={VOTE_ICON_SIZE[variant]}
        >
          {variant === 'segmented' ? (
            <Text
              className="text-xs ml-1 font-semibold"
              style={{
                color: foregroundColor,
                ...(allowCountShrink && { flexShrink: 1, minWidth: 0 }),
              }}
              numberOfLines={allowCountShrink ? 1 : undefined}
              ellipsizeMode={allowCountShrink ? 'tail' : undefined}
            >
              {typeof count === 'number' ? count : count || 0}
            </Text>
          ) : variant === 'minimal' ? (
            <Text
              className="text-sm ml-0.5 font-bold"
              style={{
                color: foregroundColor,
              }}
            >
              {count}
            </Text>
          ) : null}
        </VoteMark>
      )}
      {variant !== 'minimal' && variant !== 'segmented' && (
        <Text
          className={`ml-1 text-[13px] font-semibold ${variant === 'ghost' ? 'text-xs ml-0.5' : ''}`}
          style={{
            color: foregroundColor,
          }}
        >
          {typeof count === 'number' && count > 0
            ? count
            : variant === 'default'
              ? '0 赞同'
              : '0'}
        </Text>
      )}
    </BouncyButton>
  );
};
