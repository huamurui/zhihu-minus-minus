import { BouncyButton } from '@/components/BouncyButton';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';

/** 这里的内容要登录才有时，代替空列表显示。 */
export function SignInPrompt({ message }: { message: string }) {
  const router = useRouter();
  const buttonColor = useThemeColor({}, 'primaryTransparent');
  return (
    <View className="flex-1 items-center justify-center mt-[100px] bg-transparent">
      <Text type="secondary">{message}</Text>
      <BouncyButton
        accessibilityRole="button"
        className="mt-3 px-5 py-2 rounded-full"
        style={{ backgroundColor: buttonColor }}
        onPress={() => router.push('/login')}
      >
        <Text type="primary" className="font-bold text-sm">
          去登录
        </Text>
      </BouncyButton>
    </View>
  );
}
