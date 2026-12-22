import React from 'react';
import { Image, StyleSheet } from 'react-native';
import type { CommentStickers } from '@/api/zhihu/comment';
import { BouncyButton } from '@/components/BouncyButton';
import { Text, useThemeColor, View } from '@/components/Themed';
import type { ZhihuNotificationItem } from '@/types/zhihu';
import { formatCompactTime } from '@/utils/date';
import { getCachedImageSource } from '@/utils/imageSource';
import {
  getNotificationActors,
  getNotificationBody,
  getNotificationKind,
  getNotificationNames,
  getNotificationQuote,
  splitStickers,
} from '@/utils/notification';
import { NotificationAvatar } from './NotificationAvatar';

function withStickers(
  text: string,
  stickers: CommentStickers | undefined,
  size: number,
) {
  return splitStickers(text, stickers).map((part) =>
    part.url ? (
      <Image
        key={part.offset}
        accessibilityLabel={part.text}
        source={getCachedImageSource(part.url)}
        style={{ width: size, height: size }}
        fadeDuration={0}
      />
    ) : (
      part.text
    ),
  );
}

export const NotificationItem = React.memo(function NotificationItem({
  item,
  first,
  last,
  stickers,
  onPress,
}: {
  item: ZhihuNotificationItem;
  first: boolean;
  last: boolean;
  stickers?: CommentStickers;
  onPress: (item: ZhihuNotificationItem) => void;
}) {
  const surface = useThemeColor({}, 'surface');
  const divider = useThemeColor({}, 'divider');
  const border = useThemeColor({}, 'border');
  const unreadColor = useThemeColor({}, 'primary');
  const names = getNotificationNames(item);
  const verb = typeof item.content === 'object' ? item.content?.verb : '';
  const body = getNotificationBody(item);
  // With a quote the body is what somebody wrote; without one it is only the
  // title of the user's own content, which one line identifies well enough.
  const quote = getNotificationQuote(item);
  const isSystem = names === null;

  return (
    <BouncyButton
      onPress={() => onPress(item)}
      style={[
        styles.row,
        { backgroundColor: surface },
        first && styles.first,
        last && styles.last,
      ]}
    >
      <NotificationAvatar
        actor={getNotificationActors(item)[0]}
        kind={getNotificationKind(item)}
      />
      <View className="flex-1 ml-3.5 bg-transparent">
        <View className="flex-row items-center bg-transparent">
          <Text className="flex-1 text-sm font-bold" numberOfLines={1}>
            {names ?? (verb || '系统通知')}
          </Text>
          <Text type="secondary" className="ml-2 text-xs">
            {formatCompactTime(item.create_time)}
          </Text>
          {item.is_read === false && (
            <View
              accessible
              accessibilityLabel="未读"
              style={[styles.unread, { backgroundColor: unreadColor }]}
            />
          )}
        </View>
        {!isSystem && verb ? (
          <Text type="secondary" className="mt-0.5 text-[13px]">
            {verb}
          </Text>
        ) : null}
        <Text
          className="mt-1 text-sm leading-5"
          numberOfLines={quote || isSystem ? 3 : 1}
        >
          {withStickers(body, stickers, 18)}
        </Text>
        {quote ? (
          <View
            className="mt-1.5 pl-2 bg-transparent"
            style={{ borderLeftWidth: 2, borderLeftColor: border }}
          >
            <Text type="secondary" className="text-xs" numberOfLines={1}>
              {withStickers(quote, stickers, 14)}
            </Text>
          </View>
        ) : null}
      </View>
      {!last && <View style={[styles.divider, { backgroundColor: divider }]} />}
    </BouncyButton>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    marginHorizontal: 6,
    padding: 16,
    // The button rounds itself by default, which would notch the card's sides.
    borderRadius: 0,
  },
  first: { borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  last: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  unread: { width: 8, height: 8, borderRadius: 4, marginLeft: 6 },
  divider: {
    position: 'absolute',
    left: 70,
    right: 16,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
