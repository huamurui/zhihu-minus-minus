import { GlassContainer } from 'expo-glass-effect';
import type React from 'react';
import {
  View as NativeView,
  StyleSheet,
  type TextInputInstance,
} from 'react-native';
import type { CommentItem } from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import {
  CommentComposer,
  type CommentDraft,
} from '@/components/CommentComposer';
import { CommentContent } from '@/components/CommentContent';
import { CommentIdentityBadges } from '@/components/CommentIdentityBadges';
import { CommentReplyBox } from '@/components/CommentReplyBox';
import { useContentCardSurface } from '@/components/contentCardSurface';
import { Icon } from '@/components/icons/Icon';
import { LikeButton } from '@/components/LikeButton';
import { StableAvatar } from '@/components/StableAvatar';
import {
  FloatingSurface,
  useIsLiquidGlassActive,
} from '@/components/surfaces/FloatingSurface';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { formatDate } from '@/utils/date';

interface CommentQuoteCardProps {
  text: string;
  label?: string;
  numberOfLines?: number | null;
  onPress?: () => void;
  footer?: React.ReactNode;
}

/** Shared "正在讨论" excerpt card used by full comment screens and segment sheets. */
export function CommentQuoteCard({
  text,
  label = '正在讨论',
  numberOfLines = 4,
  onPress,
  footer,
}: CommentQuoteCardProps) {
  const colorScheme = useColorScheme();
  const surfaceColor = Colors[colorScheme].surface;
  const borderColor = Colors[colorScheme].border;
  const textColor = Colors[colorScheme].text;
  const tintColor = useThemeColor({}, 'link');
  const cardBody = (
    <>
      <View className="flex-row items-center mb-1 bg-transparent">
        <Icon name="message-circle" size={14} color={tintColor} />
        <Text
          style={{
            color: tintColor,
            fontSize: 12,
            fontWeight: '700',
            marginLeft: 5,
          }}
        >
          {label}
        </Text>
      </View>
      <Text
        numberOfLines={numberOfLines ?? undefined}
        style={{
          fontSize: 13.5,
          lineHeight: 19,
          color: textColor,
          opacity: 0.9,
        }}
      >
        "{text}"
      </Text>
    </>
  );

  return (
    <View
      style={{
        backgroundColor: surfaceColor,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor,
        paddingHorizontal: 14,
        paddingVertical: 10,
        marginBottom: 10,
        borderRadius: 14,
        marginHorizontal: 14,
        marginTop: 6,
      }}
    >
      {onPress ? (
        <BouncyButton onPress={onPress} style={{ borderRadius: 8 }}>
          {cardBody}
        </BouncyButton>
      ) : (
        cardBody
      )}
      {footer}
    </View>
  );
}

/** Space between a comment card and the screen edge, as for the feed cards. */
export const COMMENT_CARD_MARGIN = 6;

interface CommentListItemProps {
  item: CommentItem;
  stickers?: Readonly<Record<string, string>>;
  contentWidth: number;
  canPostComment: boolean;
  isSubmitting: boolean;
  isDeleting: boolean;
  onPressProfile: (token: string) => void;
  onPressReply: (item: CommentItem) => void;
  onPressDelete: (commentId: string | number) => void;
  onLongPress: (item: CommentItem) => void;
  onPressReplies: (item: CommentItem) => void;
  repliesExpanded?: boolean;
  onToggleReplies?: (item: CommentItem) => void;
  /** Draw a card on the page background; otherwise a plain row for sheets. */
  card?: boolean;
}

export function canDeleteCommentItem(item: CommentItem): boolean {
  return item.can_delete === true || item.allow_delete === true;
}

/** Shared root comment row with inline replies, actions, and long-press menu hook. */
export function CommentListItem({
  item,
  stickers,
  contentWidth,
  canPostComment,
  isSubmitting,
  isDeleting,
  onPressProfile,
  onPressReply,
  onPressDelete,
  onLongPress,
  onPressReplies,
  repliesExpanded,
  onToggleReplies,
  card = false,
}: CommentListItemProps) {
  const colorScheme = useColorScheme();
  const cardSurface = useContentCardSurface({ radius: 12, gap: 8 });
  const borderColor = Colors[colorScheme].border;
  const textSecondary = Colors[colorScheme].textSecondary;
  const dangerColor = Colors[colorScheme].danger;

  return (
    <BouncyButton
      accessible={false}
      onLongPress={() => onLongPress(item)}
      delayLongPress={400}
      style={[
        { paddingHorizontal: 15, paddingVertical: 13 },
        card
          ? [cardSurface, { marginHorizontal: COMMENT_CARD_MARGIN }]
          : {
              borderRadius: 0,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: borderColor,
            },
      ]}
    >
      <View className="flex-row bg-transparent">
        <BouncyButton
          onPress={() =>
            onPressProfile(
              item.author.member.url_token || item.author.member.id,
            )
          }
          style={{ borderRadius: 16 }}
        >
          <StableAvatar
            uri={item.author.member.avatar_url}
            className="w-8 h-8 rounded-full"
          />
        </BouncyButton>
        <View className="flex-1 ml-3 bg-transparent">
          <BouncyButton
            onPress={() =>
              onPressProfile(
                item.author.member.url_token || item.author.member.id,
              )
            }
            style={{ alignSelf: 'flex-start', borderRadius: 4 }}
          >
            <Text className="font-semibold text-sm mb-1">
              {item.author.member.name}
              <CommentIdentityBadges comment={item} />
            </Text>
          </BouncyButton>
          <View className="mt-2 bg-transparent">
            <CommentContent
              stickers={stickers}
              htmlContent={item.content}
              width={contentWidth}
            />
          </View>

          <View className="flex-row justify-between items-center bg-transparent">
            <Text
              style={{
                fontSize: 12,
                color: textSecondary,
                opacity: 0.65,
              }}
            >
              {[
                item.created_time ? formatDate(item.created_time) : null,
                item.address_text ? item.address_text : null,
              ]
                .filter(Boolean)
                .join('  ·  ')}
            </Text>
            <View className="flex-row items-center bg-transparent">
              <LikeButton
                id={item.id}
                count={item.vote_count || 0}
                voted={item.relationship?.voting || 0}
                type="comments"
                variant="ghost"
              />
              <BouncyButton
                disabled={!canPostComment || isSubmitting}
                onPress={() => onPressReply(item)}
                style={{ marginLeft: 15, borderRadius: 4 }}
              >
                <Text type="secondary" className="text-xs font-medium py-1">
                  回复
                </Text>
              </BouncyButton>
              {canDeleteCommentItem(item) && (
                <BouncyButton
                  disabled={isDeleting}
                  onPress={() => onPressDelete(item.id)}
                  style={{ marginLeft: 15, borderRadius: 4 }}
                >
                  <Text
                    className="text-xs font-medium py-1"
                    style={{ color: dangerColor }}
                  >
                    删除
                  </Text>
                </BouncyButton>
              )}
            </View>
          </View>

          <CommentReplyBox
            item={item}
            stickers={stickers}
            contentWidth={contentWidth}
            onPressProfile={onPressProfile}
            onPressReplies={onPressReplies}
            expanded={repliesExpanded}
            onToggleExpanded={onToggleReplies}
          />
        </View>
      </View>
    </BouncyButton>
  );
}

interface CommentComposerSurfaceProps {
  canPostComment: boolean;
  disabledHint: string;
  inputRef: React.RefObject<TextInputInstance | null>;
  inputText: string;
  isSubmitting: boolean;
  onChangeText: (text: string) => void;
  onSubmit: (draft: CommentDraft) => Promise<void>;
  onCancelReply: () => void;
  replyToName?: string;
}

/** Shared floating glass/surface composer bar used by comment screens and sheets. */
export function CommentComposerSurface({
  canPostComment,
  disabledHint,
  inputRef,
  inputText,
  isSubmitting,
  onChangeText,
  onSubmit,
  onCancelReply,
  replyToName,
}: CommentComposerSurfaceProps) {
  const colorScheme = useColorScheme();
  const borderColor = Colors[colorScheme].border;
  const textColor = Colors[colorScheme].text;
  const tintColor = useThemeColor({}, 'link');
  const useGlass = useIsLiquidGlassActive();
  const ComposerContainer = useGlass ? GlassContainer : NativeView;

  return (
    <ComposerContainer {...(useGlass ? { spacing: 8 } : {})}>
      <FloatingSurface
        glassStyle="regular"
        colorScheme={useGlass ? 'auto' : colorScheme}
        intensity={100}
        tint={colorScheme === 'dark' ? 'dark' : 'light'}
        style={{
          borderRadius: 30,
          overflow: 'hidden',
        }}
      >
        {canPostComment ? (
          <CommentComposer
            useGlass={useGlass}
            colorScheme={colorScheme}
            borderColor={borderColor}
            inputRef={inputRef}
            inputText={inputText}
            isSubmitting={isSubmitting}
            onChangeText={onChangeText}
            onSubmit={onSubmit}
            onCancelReply={onCancelReply}
            placeholder={
              replyToName
                ? `回复 ${replyToName}...`
                : '既然来了，就留下点什么吧...'
            }
            replyToName={replyToName}
            textColor={textColor}
            tintColor={tintColor}
          />
        ) : (
          <Text
            type="secondary"
            style={{
              paddingHorizontal: 18,
              paddingVertical: 14,
              fontSize: 13,
              lineHeight: 19,
            }}
          >
            {disabledHint}
          </Text>
        )}
      </FloatingSurface>
    </ComposerContainer>
  );
}
