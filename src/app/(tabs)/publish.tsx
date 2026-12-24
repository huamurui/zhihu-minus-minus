import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BouncyButton } from '@/components/BouncyButton';
import { Text, ThemedIcon, useThemeColor, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { iconSize } from '@/constants/iconSize';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';

const PUBLISH_OPTIONS = [
  {
    id: 'answer',
    title: '写回答',
    subtitle: '分享你的见解',
    icon: 'edit',
    colorType: 'primary',
  },
  {
    id: 'article',
    title: '写文章',
    subtitle: '记录生活点滴',
    icon: 'file-text',
    colorType: 'warning',
  },
  {
    id: 'pin',
    title: '发想法',
    subtitle: '随时捕捉灵感',
    icon: 'bulb',
    colorType: 'success',
  },
  {
    id: 'question',
    title: '提问题',
    subtitle: '向世界发问',
    icon: 'help-circle',
    colorType: 'danger',
  },
] as const;

const PUBLISH_ROUTES = {
  answer: '/publish/answer',
  article: '/publish/article',
  pin: '/publish/pin',
  question: '/publish/question',
} as const;

export default function PublishView() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const colorScheme = useColorScheme();

  const colors = {
    primary: useThemeColor({}, 'link'),
    warning: useThemeColor({}, 'warning'),
    success: useThemeColor({}, 'success'),
    danger: useThemeColor({}, 'danger'),
  };

  const handlePublish = (id: keyof typeof PUBLISH_ROUTES) => {
    router.push(PUBLISH_ROUTES[id]);
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      // 滑去「我的」时会从旁边经过，滚动条正好亮在两页中间。
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingHorizontal: 24,
        paddingBottom: insets.bottom + 24,
      }}
    >
      <View
        className="mb-10 items-center"
        style={{ paddingTop: insets.top + 60 }}
      >
        <Text className="text-[28px] font-extrabold mb-2 text-foreground dark:text-foreground-dark">
          发布内容
        </Text>
        <Text type="secondary" className="text-base opacity-70">
          让世界看到你的思考
        </Text>
      </View>

      <View className="w-full bg-transparent">
        {PUBLISH_OPTIONS.map((item) => (
          <BouncyButton
            key={item.id}
            className="flex-row items-center p-5 rounded-[20px] mb-4 border bg-surface dark:bg-surface-dark"
            style={[{ borderColor: Colors[colorScheme].border }]}
            onPress={() => handlePublish(item.id)}
          >
            <View
              className="w-14 h-14 rounded-2xl justify-center items-center mr-4"
              style={{ backgroundColor: `${colors[item.colorType]}15` }}
            >
              <ThemedIcon
                name={item.icon}
                size={32}
                colorType={item.colorType}
              />
            </View>
            <View className="flex-1 bg-transparent">
              <Text className="text-lg font-bold mb-1 text-foreground dark:text-foreground-dark">
                {item.title}
              </Text>
              <Text className="text-[13px] opacity-60 text-foreground dark:text-foreground-dark">
                {item.subtitle}
              </Text>
            </View>
            <View className="ml-2 bg-transparent">
              <ThemedIcon
                name="chevron-right"
                size={iconSize.compact}
                colorType="secondary"
              />
            </View>
          </BouncyButton>
        ))}
      </View>
    </ScrollView>
  );
}
