import { useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { View as NativeView, type ViewInstance } from 'react-native';
import {
  getContentCollectionMetadata,
  getContentVoteCount,
  getContentVoteState,
  type VoteContentType,
} from '@/api/zhihu';
import { CollectionButton } from '@/components/CollectionButton';
import { Icon } from '@/components/icons/Icon';
import { MoreActionsButton } from '@/components/MoreActionsButton';
import { PaidTag } from '@/components/PaidTag';
import { Text, useThemeColor, View } from '@/components/Themed';
import { iconSize } from '@/constants/iconSize';
import { usePaneSelection } from '@/features/adaptive-layout/reading';
import { usePaneRouter as useRouter } from '@/features/adaptive-layout/usePaneRouter';
import { useCollectionStore } from '@/store/useCollectionStore';
import type { ZhihuContentSegment } from '@/types/zhihu';
import { seedAnswerPreviewEntry } from '@/utils/answerPreviewEntry';
import { getAnswerReadingRouteParams } from '@/utils/answerReadingContext';
import { seedContentDetailPreview } from '@/utils/contentDetailPreview';
import { getCoverImage, stripImageLabels } from '@/utils/coverImage';
import { formatDate } from '@/utils/date';
import { isPaidContent } from '@/utils/paidContent';
import { htmlToPlainText } from '@/utils/plainText';
import { getZhihuVideoSource } from '@/utils/zhihuVideo';
import { BouncyButton } from './BouncyButton';
import { CardThumbnail } from './CardThumbnail';
import { useContentCardSurface } from './contentCardSurface';
import { LikeButton } from './LikeButton';
import { type ShareContentType, ShareMenu } from './ShareMenu';

type CreationType = 'answer' | 'article' | 'question' | 'pin' | 'video';

interface CreationItem {
  id: string | number;
  type?: string;
  title?: string;
  titleString?: string;
  content?: string | readonly ZhihuContentSegment[];
  excerpt?: string;
  url?: string;
  voteCount?: number;
  voteup_count?: number;
  voted?: number;
  reaction_count?: number;
  like_count?: number;
  comment_count?: number;
  favlists_count?: number;
  favlistsCount?: number;
  favorite_count?: number;
  answer_count?: number;
  follower_count?: number;
  created?: number;
  created_time?: number;
  updated?: number;
  updated_time?: number;
  thumbnail?: string;
  thumbnail_info?: { thumbnails?: readonly unknown[] };
  link_card_info?: Record<string, string>;
  question?: {
    id?: string | number;
    title?: string;
    titleString?: string;
  };
  author?: {
    id?: string | number;
    name?: string;
    avatar?: string;
    avatar_url?: string;
    url_token?: string;
    headline?: string;
  };
  answer_type?: string;
  comment_permission?: string;
  paid_info?: unknown;
  relationship?: { voting?: number; is_favorited?: boolean };
  reaction?: {
    statistics?: { favorites?: number; like_count?: number };
    relation?: { faved?: boolean };
  };
}

interface CreationCardProps {
  item: CreationItem;
  type: CreationType;
  onPress?: () => void;
  excerpt?: React.ReactNode;
  /** 本地记录和接口都没有收藏状态时使用，例如自己收藏夹里的内容。 */
  defaultCollected?: boolean;
}

interface CreationCardHandle {
  measureFooter: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
  id: string;
}

export const CreationCard = React.forwardRef<
  CreationCardHandle,
  CreationCardProps
>(
  (
    {
      item,
      type,
      // The whole ordinary card opens its content route or this override.
      onPress,
      excerpt,
      defaultCollected,
    }: CreationCardProps,
    ref,
  ) => {
    const router = useRouter();
    const queryClient = useQueryClient();
    const selected = usePaneSelection(`${type}s`, item.id);
    const selectedBorder = useThemeColor({}, 'link');
    const secondaryColor = useThemeColor({}, 'textSecondary');
    const surface = useContentCardSurface({ radius: 12, gap: 10 });
    const [menuVisible, setMenuVisible] = React.useState(false);
    const footerRef = React.useRef<ViewInstance>(null);
    const cover = React.useMemo(
      () => (item ? getCoverImage(item) : null),
      [item],
    );

    const voteContentType: VoteContentType | null =
      type === 'article'
        ? 'articles'
        : type === 'pin'
          ? 'pins'
          : type === 'answer'
            ? 'answers'
            : null;
    const storeCollected = useCollectionStore(
      (state) => state.collectedStatusMap[item.id.toString()],
    );
    const collection = getContentCollectionMetadata(item);
    const activeCollected =
      storeCollected ?? collection.isCollected ?? defaultCollected;
    const identity = `${type}:${item.id}`;
    const previousIdentity = React.useRef(identity);
    React.useEffect(() => {
      if (previousIdentity.current === identity) return;
      previousIdentity.current = identity;
      setMenuVisible(false);
    }, [identity]);

    React.useImperativeHandle(ref, () => ({
      measureFooter: (callback) => footerRef.current?.measureInWindow(callback),
      id: item.id.toString(),
    }));

    const handlePress = () => {
      if (type === 'answer') {
        // 收藏夹接口不返回收藏状态，卡片上的星标是推出来的，要一起带过去。
        seedAnswerPreviewEntry(queryClient, {
          ...item,
          type,
          isCollected: activeCollected,
        });
      } else if (type === 'article' || type === 'pin') {
        seedContentDetailPreview(queryClient, type, item);
      }
      if (onPress) {
        onPress();
        return;
      }
      const cleanTitle = (value: unknown) => {
        if (typeof value === 'string') return value;
        if (item.titleString) return item.titleString;
        if (item.question?.titleString) return item.question.titleString;
        return '';
      };
      if (type === 'video') {
        router.push({
          pathname: '/video/[id]',
          params: {
            id: item.id,
            title: cleanTitle(item.title),
            source: getZhihuVideoSource(item.type) || 'zvideo',
          },
        });
      } else {
        router.push({
          pathname: `/${type}/[id]`,
          params: {
            id: item.id,
            title: cleanTitle(item.title || item.question?.title),
            questionId: item.question?.id,
            ...(type === 'answer' ? getAnswerReadingRouteParams() : {}),
          },
        });
      }
    };

    const getExcerpt = () => {
      if (excerpt !== undefined) {
        return typeof excerpt === 'string'
          ? htmlToPlainText(excerpt, { singleLine: true })
          : excerpt;
      }
      if (!item) return '';

      let content = item.excerpt || item.content;
      if (type === 'pin' && Array.isArray(item.content)) {
        content = item.content
          .filter((segment) => segment.type === 'text')
          .map((segment) => segment.content || segment.own_text || '')
          .join('');
      } else if (type === 'pin' && typeof item.content === 'string') {
        content = item.content;
      }
      return typeof content === 'string'
        ? htmlToPlainText(content, { singleLine: true }).slice(0, 100)
        : '';
    };

    const getTitle = () => {
      if (type === 'pin') return '发布了想法';
      if (type === 'video') return item.title || '发布了视频';
      return item.title || item.question?.title || '未知内容';
    };

    const displayTypeForShare: ShareContentType = type;
    const timestamp =
      item.updated_time ?? item.updated ?? item.created_time ?? item.created;
    const shareExcerpt = getExcerpt();

    return (
      <BouncyButton
        onPress={handlePress}
        accessibilityState={selected ? { selected: true } : undefined}
        style={[
          { borderWidth: 1.5, borderColor: 'transparent' },
          surface,
          selected && { borderColor: selectedBorder },
        ]}
        className="px-4 pt-4"
      >
        <View>
          <Text
            className="text-[16px] font-bold mb-1.5 leading-6 text-foreground dark:text-foreground-dark"
            numberOfLines={2}
          >
            {isPaidContent(item) ? <PaidTag /> : null}
            {getTitle()}
          </Text>
        </View>
        <View className="flex-row bg-transparent mt-1">
          <View className="flex-1 bg-transparent" pointerEvents="none">
            <Text
              type="secondary"
              className="text-[15px]"
              style={{ lineHeight: 27 }}
              numberOfLines={3}
            >
              {cover && typeof shareExcerpt === 'string'
                ? stripImageLabels(shareExcerpt)
                : shareExcerpt}
            </Text>
          </View>
          {cover ? <CardThumbnail key={cover} uri={cover} /> : null}
        </View>

        <NativeView
          ref={footerRef}
          // 「⋯」的点击区高 44，已经把这一行上下撑开，不再另加间距。
          className="flex-row justify-between items-center bg-transparent"
        >
          {type !== 'question' && type !== 'video' ? (
            <View className="flex-row items-center bg-transparent">
              <LikeButton
                id={item.id}
                count={
                  item.voteCount ??
                  (voteContentType
                    ? getContentVoteCount(voteContentType, item)
                    : undefined) ??
                  0
                }
                voted={
                  item.voted !== undefined
                    ? item.voted
                    : voteContentType
                      ? (getContentVoteState(voteContentType, item) ?? 0)
                      : 0
                }
                type={voteContentType ?? 'answers'}
                variant="ghost"
              />
              <BouncyButton
                accessibilityRole="button"
                accessibilityLabel="评论"
                onPress={() => {
                  const commentType =
                    type === 'article'
                      ? 'article'
                      : type === 'pin'
                        ? 'pin'
                        : 'answer';
                  router.push(
                    `/comments/${item.id}?type=${commentType}&count=${item.comment_count || 0}`,
                  );
                }}
                className="flex-row items-center justify-center ml-3 p-2 rounded-full bg-transparent"
              >
                <Icon
                  name="message-circle"
                  size={iconSize.list}
                  color={secondaryColor}
                />
                <Text
                  type="secondary"
                  className="ml-1 text-[13px] font-semibold"
                >
                  {(item.comment_count ?? 0) > 0 ? item.comment_count : '0'}
                </Text>
              </BouncyButton>
              {/* 收藏数常缺失（如收藏夹内容），星标放在有计数的按钮之后，避免间距不齐。 */}
              {type === 'answer' || type === 'article' ? (
                <CollectionButton
                  id={item.id}
                  type={type}
                  isCollected={activeCollected}
                  count={collection.favlistsCount}
                  variant="inline"
                />
              ) : null}
            </View>
          ) : (
            <Text
              type="secondary"
              className="text-xs text-tertiary dark:text-tertiary-dark"
            >
              {type === 'question'
                ? `${item.answer_count || 0} 回答 · ${item.follower_count || 0} 关注`
                : `${item.reaction?.statistics?.like_count || item.voteup_count || 0} 赞同 · ${item.comment_count || 0} 评论`}
            </Text>
          )}

          <View className="flex-row items-center bg-transparent ml-auto">
            <Text
              type="secondary"
              className="text-xs text-tertiary dark:text-tertiary-dark mr-3"
            >
              {timestamp ? formatDate(timestamp) : ''}
            </Text>
            <MoreActionsButton
              onPress={() => setMenuVisible(true)}
              color={secondaryColor}
              style={{ marginRight: -4 }}
            />
          </View>
        </NativeView>

        {menuVisible && (
          <ShareMenu
            visible
            onClose={() => setMenuVisible(false)}
            type={displayTypeForShare}
            data={{
              id: item.id,
              title: getTitle(),
              author: item.author?.name,
              authorHeadline: item.author?.headline,
              questionId: item.question?.id,
              isCollected: activeCollected,
              excerpt:
                typeof shareExcerpt === 'string' ? shareExcerpt : undefined,
              url: item.url,
            }}
          />
        )}
      </BouncyButton>
    );
  },
);
