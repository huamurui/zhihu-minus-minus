import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Themed';
import {
  clearStalls,
  formatStallReport,
  getStalls,
} from '@/features/diagnostics/tapTrace';

/** 临时诊断：卡顿记录。入口不在界面上，用 adb 打开 zhihu--://stall-log。 */
export default function StallLogScreen() {
  const [report, setReport] = useState(() => formatStallReport(getStalls()));
  const refresh = () => setReport(formatStallReport(getStalls()));

  return (
    <>
      <Stack.Screen options={{ title: '卡顿记录' }} />
      <View style={styles.actions}>
        <Pressable onPress={refresh} style={styles.button}>
          <Text>刷新</Text>
        </Pressable>
        <Pressable
          onPress={() => void Clipboard.setStringAsync(report)}
          style={styles.button}
        >
          <Text>复制</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            clearStalls();
            refresh();
          }}
          style={styles.button}
        >
          <Text>清空</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text selectable style={styles.report}>
          {report}
        </Text>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  button: { paddingHorizontal: 12, paddingVertical: 6 },
  content: { padding: 12, paddingBottom: 48 },
  report: { fontSize: 11, lineHeight: 15, fontVariant: ['tabular-nums'] },
});
