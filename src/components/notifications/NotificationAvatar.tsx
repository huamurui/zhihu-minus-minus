import { useQuery } from '@tanstack/react-query';
import { StyleSheet } from 'react-native';
import { getMember } from '@/api/zhihu';
import { ActionIcon, type ActionIconName } from '@/components/ActionIcon';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, useThemeColor, View } from '@/components/Themed';
import type { ZhihuNotificationActor } from '@/types/zhihu';
import type { NotificationKind } from '@/utils/notification';

const DAY = 24 * 60 * 60 * 1000;
const SIZE = 40;

const BADGES: Record<
  Exclude<NotificationKind, 'system'>,
  {
    icon: ActionIconName;
    color: 'primary' | 'danger' | 'success' | 'warning';
    foreground?: 'onPrimary' | 'onSuccess' | 'onWarning';
  }
> = {
  vote: { icon: 'vote-up-active', color: 'primary', foreground: 'onPrimary' },
  // White on red is 3.3:1: too low for text, enough for a symbol.
  like: { icon: 'heart', color: 'danger' },
  comment: {
    icon: 'comment-bubble',
    color: 'primary',
    foreground: 'onPrimary',
  },
  follow: { icon: 'person-add', color: 'success', foreground: 'onSuccess' },
  invite: { icon: 'mail', color: 'warning', foreground: 'onWarning' },
};

/** Notifications name people without a picture, so each one is looked up. */
function useActorAvatar(actor: ZhihuNotificationActor | undefined) {
  const token = actor?.url_token;
  const { data } = useQuery({
    queryKey: ['member-avatar', token],
    queryFn: async ({ signal }) => {
      const member = await getMember(token as string, 'avatar_url', {
        signal,
        // A missing picture is no reason to open the verification page.
        skipVerification: true,
      });
      return member.avatar_url || null;
    },
    enabled: Boolean(token) && !actor?.avatar_url,
    staleTime: DAY,
    gcTime: DAY,
    retry: false,
    // Rows come and go while scrolling; a failed one is not asked for again.
    retryOnMount: false,
  });
  return actor?.avatar_url || data;
}

function KindBadge({ kind }: { kind: keyof typeof BADGES }) {
  const { icon, color, foreground } = BADGES[kind];
  const background = useThemeColor({}, color);
  const onColor = useThemeColor({}, foreground ?? 'onPrimary');
  const iconColor = foreground ? onColor : '#ffffff';
  const ring = useThemeColor({}, 'surface');
  return (
    <View
      style={[styles.badge, { backgroundColor: background, borderColor: ring }]}
    >
      <ActionIcon name={icon} size={10} color={iconColor} />
    </View>
  );
}

export function NotificationAvatar({
  actor,
  kind,
}: {
  actor: ZhihuNotificationActor | undefined;
  kind: NotificationKind;
}) {
  const uri = useActorAvatar(actor);
  const placeholder = useThemeColor({}, 'controlBackground');
  const muted = useThemeColor({}, 'textSecondary');
  const initial = actor?.name ? Array.from(actor.name)[0] : undefined;

  return (
    <View
      className="bg-transparent"
      style={styles.frame}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {uri ? (
        <StableAvatar uri={uri} style={styles.picture} />
      ) : (
        <View
          style={[
            styles.picture,
            styles.centered,
            { backgroundColor: placeholder },
          ]}
        >
          {initial ? (
            <Text style={{ fontSize: 16, fontWeight: '600', color: muted }}>
              {initial}
            </Text>
          ) : (
            <ActionIcon name="notifications" size={20} color={muted} />
          )}
        </View>
      )}
      {kind !== 'system' && <KindBadge kind={kind} />}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: SIZE, height: SIZE },
  picture: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
