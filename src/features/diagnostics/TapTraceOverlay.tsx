import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  clearTrace,
  formatTraceTime,
  getLastStall,
  getTrace,
  subscribeTrace,
} from './tapTrace';

/**
 * 临时诊断浮层。左上角的数字由 JS 每 0.2 秒加一，JS 被占住时会停住。
 * 点一下展开最近的记录，长按复制全部记录，展开后点「清空」重新开始。
 */
export function TapTraceOverlay() {
  const insets = useSafeAreaInsets();
  const [beat, setBeat] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [, setVersion] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setBeat((value) => (value + 1) % 1000),
      200,
    );
    return () => clearInterval(timer);
  }, []);
  useEffect(
    () =>
      subscribeTrace(() => {
        if (expanded) setVersion((value) => value + 1);
      }),
    [expanded],
  );

  const stall = getLastStall();
  const allLines = getTrace().map(
    (event) =>
      `${formatTraceTime(event.at).slice(3)} ${event.text}${event.count > 1 ? ` ×${event.count}` : ''}`,
  );
  const lines = allLines.slice(-60);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.root, { top: insets.top + 2 }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="诊断记录"
        onPress={() => setExpanded((value) => !value)}
        onLongPress={() => void Clipboard.setStringAsync(allLines.join('\n'))}
        style={styles.badge}
      >
        <Text style={styles.badgeText}>
          JS {String(beat).padStart(3, '0')}
          {stall
            ? ` · 卡${stall.duration}ms@${formatTraceTime(stall.at).slice(3)}`
            : ''}
        </Text>
      </Pressable>
      {expanded ? (
        <View style={styles.panel}>
          <ScrollView style={styles.list}>
            <Text style={styles.line}>{lines.join('\n')}</Text>
          </ScrollView>
          <Pressable onPress={clearTrace} style={styles.clear}>
            <Text style={styles.badgeText}>清空</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 4, right: 4, zIndex: 9999 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { color: '#fff', fontSize: 11, fontVariant: ['tabular-nums'] },
  panel: {
    marginTop: 4,
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderRadius: 8,
    padding: 6,
  },
  list: { maxHeight: 720 },
  line: { color: '#fff', fontSize: 9, lineHeight: 11.5 },
  clear: { alignSelf: 'flex-end', paddingHorizontal: 8, paddingVertical: 4 },
});
