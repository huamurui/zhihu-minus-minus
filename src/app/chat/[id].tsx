import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  type FlatListInstance,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  View as RNView,
  StyleSheet,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ChatMessage, sendMessage } from '@/api/zhihu';
import { BouncyButton } from '@/components/BouncyButton';
import { ListFooter } from '@/components/ListFooter';
import { QueryErrorView } from '@/components/QueryErrorView';
import { StableAvatar } from '@/components/StableAvatar';
import {
  Text,
  useRuntimeThemeColors,
  useThemeColor,
  View,
} from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useChatMessages } from '@/hooks/useChatMessages';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { htmlToPlainText } from '@/utils/plainText';
import { showToast } from '@/utils/toast';
import { getZhihuErrorMessage } from '@/utils/zhihuError';

export default function ChatScreen() {
  const { onPrimary } = useRuntimeThemeColors();
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const navigation = useNavigation();
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const myAvatarUrl = useAuthStore((state) => state.me?.avatar_url);
  const accountKey = useAuthStore((state) =>
    state.cookies ? (state.me?.id ?? state.me?.url_token ?? null) : null,
  );

  const [inputText, setInputText] = useState('');
  const flatListRef = useRef<FlatListInstance>(null);

  const primaryColor = useThemeColor({}, 'primarySolid');
  const borderColor = Colors[colorScheme].border;
  const surfaceColor = Colors[colorScheme].surface;
  const isDark = colorScheme === 'dark';

  useEffect(() => {
    navigation.setOptions({
      title: name || '聊天',
    });
  }, [navigation, name]);

  const {
    messages,
    isLoading,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    refetch,
    latestKey,
  } = useChatMessages(id, accountKey);

  const sendMutation = useMutation({
    mutationFn: (text: string) => sendMessage(id, text),
    onMutate: (_newText) => {
      // Optimistic update logic could go here
      setInputText('');
      Keyboard.dismiss();
      return { sessionVersion: getAuthSessionVersion(), key: latestKey };
    },
    onSuccess: (_newMessage, _text, context) => {
      if (context?.sessionVersion !== getAuthSessionVersion()) return;
      // Invalidate and refetch
      queryClient.invalidateQueries({ queryKey: context.key, exact: true });
    },
    onError: (err, text, context) => {
      if (context?.sessionVersion !== getAuthSessionVersion()) return;
      // Preserve a newer draft the user started while this request was pending.
      setInputText((current) => current || text);
      console.error('发送消息失败');
      showToast(getZhihuErrorMessage(err));
    },
  });

  const handleSend = () => {
    const text = inputText.trim();
    if (!text || sendMutation.isPending || !accountKey) return;
    sendMutation.mutate(text);
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const messageInfo = item.info;

    if (!messageInfo?.id) {
      return null;
    }

    // `user_type: 'receiver'` actually means the message was sent by ME.
    // `user_type: 'sender'` means the message was sent by the OTHER person.
    const isMe = messageInfo.user_type === 'receiver';

    // In GET API, item.sender is the OTHER person, item.receiver is ME.
    // In POST API, item.sender is ME, item.receiver is the OTHER person.
    // So we use the `id` from params to reliably find the OTHER person's avatar.
    const myAvatar =
      myAvatarUrl ||
      (item.sender?.id !== id
        ? item.sender?.avatar_url
        : item.receiver?.avatar_url);
    const otherAvatar =
      item.sender?.id === id
        ? item.sender?.avatar_url
        : item.receiver?.avatar_url;

    const avatarUrl = isMe
      ? myAvatar
      : otherAvatar ||
        'https://picx.zhimg.com/v2-2ddc5cc683982648f6f123616fb4ec09_l.png';

    const time = new Date(
      (messageInfo.created_time || Date.now() / 1000) * 1000,
    ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    return (
      <View
        className={`flex-row px-4 py-2 ${isMe ? 'justify-end' : 'justify-start'} bg-transparent`}
      >
        {!isMe && (
          <StableAvatar
            uri={avatarUrl}
            className="w-10 h-10 rounded-full bg-gray-200 mr-3"
          />
        )}

        <View
          className={`max-w-[75%] ${isMe ? 'items-end' : 'items-start'} bg-transparent`}
        >
          <View
            className={`px-4 py-2.5 rounded-2xl ${
              isMe
                ? 'rounded-tr-sm'
                : isDark
                  ? 'bg-gray-800 rounded-tl-sm'
                  : 'bg-white rounded-tl-sm'
            }`}
            style={{
              backgroundColor: isMe
                ? primaryColor
                : Colors[colorScheme].surface,
            }}
          >
            {messageInfo.content_type === 0 ? (
              <Text
                className="text-[15px] leading-6"
                style={isMe ? { color: onPrimary } : {}}
              >
                {htmlToPlainText(messageInfo.text)}
              </Text>
            ) : messageInfo.content_type === 1 ? (
              <Text type="secondary">[图片消息]</Text>
            ) : (
              <Text type="secondary">[未知消息类型]</Text>
            )}
          </View>
          <Text type="secondary" className="text-[10px] mt-1 mx-1">
            {time}
          </Text>
        </View>

        {isMe && (
          <StableAvatar
            uri={avatarUrl}
            className="w-10 h-10 rounded-full bg-gray-200 ml-3"
          />
        )}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View
        className="flex-1"
        style={{
          backgroundColor: Colors[colorScheme].backgroundSecondary,
        }}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.info?.id ?? ''}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={9}
          renderItem={renderMessage}
          inverted={true}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError)
              void fetchNextPage();
          }}
          contentContainerStyle={{ paddingVertical: 20 }}
          ListFooterComponent={() =>
            isFetchingNextPage || isFetchNextPageError ? (
              <ListFooter
                count={messages.length}
                loading={isFetchingNextPage}
                hasMore
                failed={isFetchNextPageError}
                failedText="更早的消息加载失败"
                onRetry={() => void fetchNextPage()}
                inset={false}
              />
            ) : isLoading ? (
              <ActivityIndicator
                style={{ marginTop: '50%' }}
                color={primaryColor}
              />
            ) : null
          }
          ListEmptyComponent={() =>
            !isLoading && isError ? (
              <View
                className="flex-1 items-center justify-center p-10 bg-transparent"
                style={{ transform: [{ scaleY: -1 }] }}
              >
                <QueryErrorView
                  compact
                  message="聊天记录加载失败"
                  onRetry={() => void refetch()}
                />
              </View>
            ) : !isLoading ? (
              <View
                className="flex-1 items-center justify-center p-10 bg-transparent"
                style={{ transform: [{ scaleY: -1 }] }}
              >
                <Text type="secondary">开始你们的对话吧</Text>
              </View>
            ) : null
          }
        />
      </View>

      {/* Input Area */}
      <View
        style={{
          paddingBottom: Math.max(insets.bottom, 12),
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor,
          backgroundColor: surfaceColor,
        }}
        className="px-3 pt-3 flex-row items-end"
      >
        <RNView
          className="flex-1 flex-row items-center rounded-full px-4 min-h-[40px] max-h-[100px]"
          style={{ backgroundColor: Colors[colorScheme].chatBubble }}
        >
          <TextInput
            className="flex-1 text-[15px] py-2"
            style={{ color: Colors[colorScheme].text }}
            placeholder="发送私信..."
            placeholderTextColor={Colors[colorScheme].iconMuted}
            value={inputText}
            onChangeText={setInputText}
            multiline
          />
        </RNView>

        <BouncyButton
          onPress={handleSend}
          disabled={!accountKey || !inputText.trim() || sendMutation.isPending}
          className="ml-3 w-10 h-10 rounded-full justify-center items-center"
          style={{
            backgroundColor: inputText.trim()
              ? primaryColor
              : isDark
                ? '#333'
                : '#e0e0e0',
          }}
        >
          {sendMutation.isPending ? (
            <ActivityIndicator size="small" color={onPrimary} />
          ) : (
            <Ionicons
              name="arrow-up"
              size={20}
              color={
                inputText.trim() ? onPrimary : Colors[colorScheme].textTertiary
              }
            />
          )}
        </BouncyButton>
      </View>
    </KeyboardAvoidingView>
  );
}
