import { useFlashListContext } from '@shopify/flash-list';
import { useEffect, useLayoutEffect, useState } from 'react';
import type { CommentAuthor, CommentItem } from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import { CommentContent } from '@/components/CommentContent';
import { CommentIdentityBadges } from '@/components/CommentIdentityBadges';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, useThemeColor, View } from '@/components/Themed';
import { ThemedLoadingIndicator } from '@/components/ThemedLoadingIndicator';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import {
  useCommentRepliesQuery,
  useCommentStickers,
} from '@/hooks/useCommentQueries';
import { withAlpha } from '@/utils/colorContrast';
import { getCommentReplyPreview } from '@/utils/commentReplyPreview';

/** 原地最多列出一页，再多就去回复页看，免得一条评论占掉几屏。 */
const EXPANDED_REPLY_LIMIT = 20;

interface CommentReplyBoxProps {
  item: CommentItem;
  stickers?: Readonly<Record<string, string>>;
  contentWidth: number;
  onPressProfile: (token: string) => void;
  onPressReplies: (item: CommentItem) => void;
  expanded?: boolean;
  /** 不传时不能原地展开，点一下直接去回复页。 */
  onToggleExpanded?: (item: CommentItem) => void;
}

/** 评论下方的回复框：先预览两条，点开后在原地列出回复。 */
export function CommentReplyBox({
  item,
  expanded = false,
  onToggleExpanded,
  ...rest
}: CommentReplyBoxProps) {
  const colorScheme = useColorScheme();
  const tintColor = useThemeColor({}, 'link');
  const preview = getCommentReplyPreview(item);
  if (item.child_comment_count <= 0) return null;
  const canExpand = Boolean(onToggleExpanded) && preview.hasMore;
  const boxStyle = {
    marginTop: 8,
    borderRadius: 8,
    // 不用线框，靠一层淡淡的灰和周围区分；叠在卡片或页面底色上都成立。
    backgroundColor: withAlpha(
      Colors[colorScheme].text,
      colorScheme === 'dark' ? 0.05 : 0.03,
    ),
    overflow: 'hidden',
    padding: 10,
  } as const;

  // 展开后框本身不再可点：按压效果会铺满整个大框，滑动时也容易误进回复页。
  if (canExpand && expanded) {
    return (
      <View style={boxStyle}>
        <ExpandedReplies
          {...rest}
          item={item}
          preview={preview.replies}
          moreLabel={preview.moreLabel.replace(/ →$/, '')}
          onCollapse={() => onToggleExpanded?.(item)}
        />
      </View>
    );
  }

  return (
    <BouncyButton
      accessibilityState={canExpand ? { expanded: false } : undefined}
      style={boxStyle}
      onPress={() =>
        canExpand ? onToggleExpanded?.(item) : rest.onPressReplies(item)
      }
    >
      <ReplyRows {...rest} replies={preview.replies} />
      {preview.hasMore && (
        <Text
          className={`text-xs font-medium${preview.replies.length ? ' mt-2' : ''}`}
          style={{ color: tintColor }}
        >
          {canExpand ? preview.moreLabel.replace(/ →$/, '') : preview.moreLabel}
        </Text>
      )}
    </BouncyButton>
  );
}

type ReplyRowsProps = Pick<
  CommentReplyBoxProps,
  'stickers' | 'contentWidth' | 'onPressProfile'
> & { replies: readonly CommentItem[] };

function ReplyRows({
  replies,
  stickers,
  contentWidth,
  onPressProfile,
}: ReplyRowsProps) {
  const tintColor = useThemeColor({}, 'link');
  const open = (author: CommentAuthor) => () =>
    onPressProfile(author.member.url_token || author.member.id);

  return replies.map((reply, index) => (
    <View
      key={reply.id}
      className={`flex-row items-start bg-transparent${index ? ' mt-2' : ''}`}
    >
      <StableAvatar
        uri={reply.author?.member?.avatar_url}
        className="w-[18px] h-[18px] rounded-full mr-2"
      />
      <View className="flex-1 bg-transparent">
        <Text className="text-xs">
          <Text
            className="text-xs"
            onPress={open(reply.author)}
            style={{ color: tintColor }}
          >
            {reply.author.member.name}
          </Text>
          <CommentIdentityBadges comment={reply} />
          {reply.reply_to_author ? (
            <Text type="secondary" className="text-xs">
              {' 回复 '}
              <Text
                className="text-xs"
                onPress={open(reply.reply_to_author)}
                style={{ color: tintColor }}
              >
                {reply.reply_to_author.member.name}
              </Text>
              <CommentIdentityBadges comment={reply} target="reply" />
            </Text>
          ) : null}
        </Text>
        <CommentContent
          stickers={stickers}
          htmlContent={reply.content}
          width={contentWidth - 26}
        />
      </View>
    </View>
  ));
}

function ExpandedReplies({
  item,
  preview,
  moreLabel,
  stickers,
  onPressReplies,
  onCollapse,
  ...rows
}: Omit<ReplyRowsProps, 'replies'> & {
  item: CommentItem;
  preview: readonly CommentItem[];
  moreLabel: string;
  onPressReplies: (item: CommentItem) => void;
  onCollapse: () => void;
}) {
  const tintColor = useThemeColor({}, 'link');
  // 和回复页用同一份数据：展开过再进去，内容立刻就有。
  const query = useCommentRepliesQuery(String(item.id));
  const loadedStickers = useCommentStickers(query.comments);
  const loaded = query.comments.slice(0, EXPANDED_REPLY_LIMIT);
  const hasMore =
    item.child_comment_count > loaded.length &&
    (query.hasNextPage || query.comments.length > loaded.length);
  const action = 'text-xs font-medium';

  // 回复到了框会突然变高。主动让列表在同一帧里重排，否则下面的评论会先被盖住一下。
  const list = useFlashListContext();
  const status = loaded.length || query.status;
  // biome-ignore lint/correctness/useExhaustiveDependencies: status 就是触发时机。
  useLayoutEffect(() => list?.layout(), [list, status]);

  // 等待时和收起时一样高，回复到了再一次展开，不插一行文字又去掉。
  if (!loaded.length && !query.isError && query.isFetching) {
    return (
      <>
        <ReplyRows {...rows} stickers={stickers} replies={preview} />
        <View
          accessible
          accessibilityLabel="正在加载回复"
          accessibilityState={{ busy: true }}
          className={`flex-row items-center bg-transparent${preview.length ? ' mt-2' : ''}`}
        >
          <Text className={action} style={{ color: tintColor }}>
            {moreLabel}
          </Text>
          <SlowLoadingIndicator />
        </View>
      </>
    );
  }

  return (
    <>
      <ReplyRows
        {...rows}
        stickers={loadedStickers ?? stickers}
        replies={loaded.length ? loaded : preview}
      />
      {!loaded.length && query.isError ? (
        <BouncyButton
          onPress={() => void query.refetch()}
          hitSlop={8}
          style={{
            marginTop: preview.length ? 8 : 0,
            alignSelf: 'flex-start',
          }}
        >
          <Text className={action} style={{ color: tintColor }}>
            加载失败，点这里重试
          </Text>
        </BouncyButton>
      ) : null}
      <View className="flex-row justify-between mt-2 bg-transparent">
        <BouncyButton
          accessibilityState={{ expanded: true }}
          onPress={onCollapse}
          hitSlop={8}
        >
          <Text type="secondary" className={action}>
            收起
          </Text>
        </BouncyButton>
        <BouncyButton onPress={() => onPressReplies(item)} hitSlop={8}>
          <Text className={action} style={{ color: tintColor }}>
            {hasMore
              ? `查看全部 ${item.child_comment_count} 条回复 →`
              : '去回复页 →'}
          </Text>
        </BouncyButton>
      </View>
    </>
  );
}

/** 多数回复很快就到，等一会儿还没到才转圈，免得一闪而过。 */
function SlowLoadingIndicator() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 250);
    return () => clearTimeout(timer);
  }, []);
  return visible ? (
    <ThemedLoadingIndicator
      size={12}
      strokeWidth={1.5}
      style={{ marginLeft: 6 }}
    />
  ) : null;
}
