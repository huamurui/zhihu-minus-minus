import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BouncyButton } from '@/components/BouncyButton';
import { Text, useThemeColor } from '@/components/Themed';
import { ThemedLoadingIndicator } from '@/components/ThemedLoadingIndicator';
import { useSettingsStore } from '@/store/useSettingsStore';
import { describeZhihuError } from '@/utils/zhihuError';

/** One height for every state, so the list does not move when it changes. */
export const LIST_FOOTER_HEIGHT = 56;

interface ListFooterProps {
  /** Rows in the list. An empty list says so itself, and gets no end text. */
  count: number;
  loading: boolean;
  hasMore: boolean;
  failed?: boolean;
  /** The failed request's error; its reason is shown under the message. */
  error?: unknown;
  failedText?: string;
  onRetry?: () => void;
  /** Shown while there is more but nothing loads by itself. */
  hint?: string;
  /**
   * Rows from which the end is worth pointing out. A list that does not fill
   * the screen ends in plain sight, so taller rows need fewer.
   */
  endTextFrom?: number;
  /**
   * Space the last card already leaves below itself. It is taken off here, so
   * the text and the ring sit halfway between the card and the end of the list.
   */
  cardGap?: number;
  /** Leaves room for the system navigation bar. Off when something else does. */
  inset?: boolean;
}

export function ListFooter({
  count,
  loading,
  hasMore,
  failed = false,
  error,
  failedText = '更多内容加载失败',
  onRetry,
  hint,
  endTextFrom = 8,
  cardGap = 0,
  inset = true,
}: ListFooterProps) {
  const primaryColor = useThemeColor({}, 'primary');
  const trackColor = useThemeColor({}, 'border');
  // Cards in the flat style are parted by a line, without any space.
  const flat = useSettingsStore((state) => state.surfaceStyle === 'flat');
  if (count === 0 && !loading && !failed) return null;

  const reason = failed ? describeZhihuError(error) : undefined;
  let content = null;
  if (loading || (hasMore && !failed && !hint)) {
    content = (
      <ThemedLoadingIndicator
        // Waiting for the list to ask for more, usually off screen: spinning
        // there would redraw the page nonstop.
        animating={loading}
        size={20}
        color={primaryColor}
        trackColor={trackColor}
      />
    );
  } else if (failed) {
    content = (
      <>
        <View style={styles.message}>
          <Text type="secondary" style={styles.text} numberOfLines={1}>
            {failedText}
          </Text>
          {reason ? (
            <Text type="secondary" style={styles.reason} numberOfLines={1}>
              {reason}
            </Text>
          ) : null}
        </View>
        {onRetry ? (
          <BouncyButton
            accessibilityRole="button"
            onPress={onRetry}
            className="bg-transparent"
            style={styles.retry}
          >
            <Text type="primary" style={[styles.text, styles.retryText]}>
              重新加载
            </Text>
          </BouncyButton>
        ) : null}
      </>
    );
  } else if (hint) {
    content = (
      <Text type="secondary" style={styles.text}>
        {hint}
      </Text>
    );
  } else if (!hasMore && count >= endTextFrom) {
    content = (
      <Text type="secondary" style={styles.text}>
        没有更多了
      </Text>
    );
  }

  return (
    <View>
      <View style={[styles.row, { marginTop: flat ? 0 : -cardGap }]}>
        {content}
      </View>
      {inset ? <NavigationBarSpace /> : null}
    </View>
  );
}

function NavigationBarSpace() {
  return <View style={{ height: useSafeAreaInsets().bottom }} />;
}

const styles = StyleSheet.create({
  row: {
    height: LIST_FOOTER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  message: { flexShrink: 1 },
  text: { fontSize: 13 },
  reason: { fontSize: 11, marginTop: 2 },
  retry: { height: 44, justifyContent: 'center', paddingHorizontal: 12 },
  retryText: { fontWeight: '600' },
});
