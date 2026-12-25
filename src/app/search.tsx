import { useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { Pressable, TextInput, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BouncyButton } from '@/components/BouncyButton';
import { Icon } from '@/components/icons/Icon';
import { GlassNavigationButton } from '@/components/navigation/GlassNavigationButton';
import { StackHeaderRow } from '@/components/navigation/StackHeaderRow';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { SearchContent } from '@/features/search/SearchContent';
import { useSearchInput } from '@/features/search/useSearchInput';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useSettingsStore } from '@/store/useSettingsStore';

export default function SearchScreen() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const inputRef = useRef<TextInputInstance>(null);
  const backgroundColor = useThemeColor({}, 'background');
  const surfaceColor = useThemeColor({}, 'backgroundTertiary');
  const textColor = useThemeColor({}, 'text');
  const linkColor = useThemeColor({}, 'link');
  const { q } = useLocalSearchParams<{ q?: string }>();
  const initialQuery = q?.trim();
  const { query, submittedQuery, change, submit } =
    useSearchInput(initialQuery);
  return (
    <View className="flex-1">
      {/* Header */}
      <View
        className="pb-2.5 px-[5px]"
        style={{ backgroundColor, paddingTop: insets.top + 8 }}
      >
        <View className="flex-row items-center gap-1.5">
          <StackHeaderRow
            title={'搜索'}
            gap={6}
            height={42}
            disabled={fontSizeScale > 1.1}
            back={
              <GlassNavigationButton
                icon="back"
                accessibilityLabel="返回"
                onPress={() => router.back()}
                size={40}
              />
            }
          >
            <Pressable
              onPress={() => inputRef.current?.focus()}
              className="flex-row items-center rounded-full px-3 flex-1"
              style={{ backgroundColor: surfaceColor, minHeight: 42 }}
            >
              <Icon
                name="search"
                size={18}
                color={Colors[colorScheme].iconMuted}
                style={{ marginRight: 8 }}
              />
              <TextInput
                ref={inputRef}
                className="flex-1 py-0"
                style={{
                  color: textColor,
                  fontSize: 16 * fontSizeScale,
                  textAlignVertical: 'center',
                }}
                accessibilityLabel="搜索知乎内容"
                placeholder="搜索知乎内容..."
                placeholderTextColor={Colors[colorScheme].textTertiary}
                value={query}
                onChangeText={change}
                onSubmitEditing={() => submit(query)}
                autoFocus={!initialQuery}
                returnKeyType="search"
              />
              <View className="w-[26px] items-center justify-center">
                {query.length > 0 && (
                  <BouncyButton
                    accessibilityRole="button"
                    accessibilityLabel="清空搜索"
                    className="p-1 rounded-full"
                    onPress={() => {
                      change('');
                      inputRef.current?.focus();
                    }}
                    hitSlop={15}
                  >
                    <Icon
                      name="circle-x-filled"
                      size={18}
                      color={Colors[colorScheme].textTertiary}
                    />
                  </BouncyButton>
                )}
              </View>
            </Pressable>
            <BouncyButton
              onPress={() => submit(query)}
              className="px-2.5 py-2 rounded-full"
              hitSlop={15}
            >
              <Text
                style={{ color: linkColor, fontSize: 16, fontWeight: 'bold' }}
              >
                搜索
              </Text>
            </BouncyButton>
          </StackHeaderRow>
        </View>
      </View>

      <SearchContent
        query={query}
        submittedQuery={submittedQuery}
        onSubmit={submit}
      />
    </View>
  );
}
