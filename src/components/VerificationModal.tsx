import { useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Modal, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { Icon } from '@/components/icons/Icon';
import { iconSize } from '@/constants/iconSize';
import { useVerificationStore } from '@/store/useVerificationStore';
import { AppToastHost } from './AppToastHost';
import { BouncyButton } from './BouncyButton';
import { Text, useRuntimeThemeColors, View } from './Themed';

export const VerificationModal = () => {
  const queryClient = useQueryClient();
  const colors = useRuntimeThemeColors();
  const { isVisible, verificationUrl, hide } = useVerificationStore();

  const handleNavigationStateChange = (navState: WebViewNavigation) => {
    // 知乎验证成功后通常会自动跳转回之前的页面或者知乎首页
    // 如果 URL 中不再包含 'unhuman' 且不是验证码相关的 URL，可以认为验证成功
    if (
      navState.url &&
      !navState.url.includes('unhuman') &&
      !navState.url.includes('captcha') &&
      (navState.url.includes('zhihu.com') || navState.url === 'about:blank')
    ) {
      // 延迟关闭以确保用户看到成功的反馈（如果页面有的话）
      setTimeout(() => {
        hide();
        // 恢复所有活跃的查询。这会让之前因为 40352 停掉或者已过期的查询重新加载。
        queryClient.refetchQueries({ type: 'active' });
      }, 1000);
    }
  };

  if (!verificationUrl) return null;

  return (
    <Modal
      visible={isVisible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={hide}
    >
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.surface }]}
      >
        <StatusBar style="auto" />
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.text }]}>安全验证</Text>
          <BouncyButton
            accessibilityRole="button"
            accessibilityLabel="关闭"
            onPress={hide}
            style={styles.closeButton}
          >
            <Icon name="x" size={iconSize.bar} color={colors.textSecondary} />
          </BouncyButton>
        </View>
        <WebView
          style={{ backgroundColor: colors.surface }}
          source={{ uri: verificationUrl }}
          onNavigationStateChange={handleNavigationStateChange}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          incognito={false} // 不要用无痕，这样验证后的 cookie 才能保存到系统
        />
        <AppToastHost />
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
  },
  closeButton: {
    position: 'absolute',
    right: 15,
    padding: 5,
  },
});
