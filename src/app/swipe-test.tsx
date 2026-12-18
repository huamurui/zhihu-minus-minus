import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import PagerView from 'react-native-pager-view';
import { Text } from '@/components/Themed';
import { useSwipeBackMode } from '@/features/adaptive-layout/swipeBackMode';

const ENTRY_PAGE = 1;
const PARAGRAPH = '这是一段可以选中的正文，用来测试从文字上起手的滑动。'.repeat(
  12,
);

/**
 * 临时诊断：复现回答页的左右翻页和滑动返回。从第 2 页（打开的回答）开始，
 * 在这一页右滑返回、左滑翻页；其他页左右滑只翻页。入口不在界面上，用 adb 打开 zhihu--://swipe-test。
 */
export default function SwipeTestScreen() {
  // 从第 2 页打开，模拟「打开的回答左边还有排名更靠前的回答」。
  const [page, setPage] = useState(ENTRY_PAGE);
  useSwipeBackMode(page === ENTRY_PAGE ? 'rightward' : 'off');
  return (
    <>
      <Stack.Screen options={{ title: `滑动测试 第 ${page + 1} 页` }} />
      <PagerView
        style={styles.pager}
        initialPage={ENTRY_PAGE}
        onPageSelected={(event) => setPage(event.nativeEvent.position)}
      >
        {[0, 1, 2].map((index) => (
          <View key={index} style={styles.page}>
            <ScrollView contentContainerStyle={styles.content}>
              <Text style={styles.title}>第 {index + 1} 页</Text>
              <Text selectable style={styles.body}>
                {PARAGRAPH}
              </Text>
              <Text selectable style={styles.body}>
                {PARAGRAPH}
              </Text>
            </ScrollView>
          </View>
        ))}
      </PagerView>
    </>
  );
}

const styles = StyleSheet.create({
  pager: { flex: 1 },
  page: { flex: 1 },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 24, fontWeight: '700' },
  body: { fontSize: 17, lineHeight: 28 },
});
