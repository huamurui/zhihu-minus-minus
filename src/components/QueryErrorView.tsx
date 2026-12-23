import Ionicons from '@expo/vector-icons/Ionicons';
import { BouncyButton } from '@/components/BouncyButton';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useAuthStore } from '@/store/useAuthStore';
import {
  describeZhihuError,
  getZhihuErrorCode,
  getZhihuErrorStatus,
  ZHIHU_RISK_CONTROL_CODE,
} from '@/utils/zhihuError';

interface QueryErrorViewProps {
  message?: string;
  /** The failed request's error; its reason is shown under the message. */
  error?: unknown;
  onRetry: () => void;
  compact?: boolean;
  /**
   * The same content on Zhihu's website. Offered when Zhihu refuses the app:
   * opening the page there lets the app load it afterwards.
   */
  webPath?: string;
}

/** What can get past Zhihu's refusal: signing in, or a visit to its website. */
function RefusalAction({ websitePath }: { websitePath?: string }) {
  const router = useRouter();
  const signedIn = useAuthStore((state) => Boolean(state.cookies));
  if (signedIn && !websitePath) return null;
  return (
    <BouncyButton
      accessibilityRole="button"
      className="mt-1 px-5 py-2"
      onPress={() =>
        router.push(
          signedIn
            ? {
                pathname: '/settings/zhihu-web',
                params: { path: websitePath },
              }
            : '/login',
        )
      }
    >
      <Text type="primary" className="text-sm">
        {signedIn ? '在网页中打开' : '去登录'}
      </Text>
    </BouncyButton>
  );
}

export function QueryErrorView({
  message = '加载失败，请检查网络后重试',
  error,
  onRetry,
  compact = false,
  webPath,
}: QueryErrorViewProps) {
  // 紧凑样式嵌在已有内容里，那一屏通常已经有主要按钮。
  const buttonColor = useThemeColor(
    {},
    compact ? 'controlBackground' : 'primaryTransparent',
  );
  const buttonTextColor = useThemeColor({}, compact ? 'text' : 'link');
  const mutedColor = useThemeColor({}, 'textTertiary');
  const reason = describeZhihuError(error);
  const status = getZhihuErrorStatus(error);

  return (
    <View
      className={`items-center justify-center bg-transparent ${compact ? 'px-4 py-5' : 'px-8 py-16'}`}
    >
      <Ionicons
        name="cloud-offline-outline"
        size={compact ? 26 : 40}
        color={mutedColor}
      />
      <Text type="secondary" className="text-center mt-2 text-sm">
        {message}
      </Text>
      {reason ? (
        <Text
          type="secondary"
          selectable
          className="text-center mt-1 text-xs"
          style={{ color: mutedColor }}
        >
          {reason}
        </Text>
      ) : null}
      <BouncyButton
        accessibilityRole="button"
        className="mt-3 px-5 py-2 rounded-full"
        style={{ backgroundColor: buttonColor }}
        onPress={onRetry}
      >
        <Text className="font-bold text-sm" style={{ color: buttonTextColor }}>
          重新加载
        </Text>
      </BouncyButton>
      {status === 401 || status === 403 ? (
        <RefusalAction
          websitePath={
            getZhihuErrorCode(error) === ZHIHU_RISK_CONTROL_CODE
              ? webPath
              : undefined
          }
        />
      ) : null}
    </View>
  );
}
