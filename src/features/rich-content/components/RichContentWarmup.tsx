import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { warmCommonGlyphs } from '@/modules/zhihu-rich-text';
import { useSettingsStore } from '@/store/useSettingsStore';
import { createRichContentMetrics } from '../presentation';
import {
  isRichTextNativeAvailable,
  ZhihuNativeContent,
} from './ZhihuNativeContent';

/** Leave the launch and the first list alone. */
const START_DELAY_MS = 1500;
/** Long enough for the sample to be drawn once after it is measured. */
const DRAWN_MS = 100;
/** Drop the sample even when the native view never reports a height. */
const GIVE_UP_MS = 3000;
const SAMPLE_WIDTH = 320;
/** The styles and scripts nearly every answer uses, so their fonts are loaded. */
const SAMPLE =
  '<p>预备 <b>粗体 Bold 123</b>，<a href="https://www.zhihu.com">链接</a> <code>code</code>。</p><blockquote>引用 “abc”</blockquote>';

const renderNothing = () => null;

/**
 * The first native text view of a process loads its classes, the system
 * selection services and the fonts, which takes several frames. Lay out one
 * short sample while the reader is still looking at the first list, so that the
 * first page they open does not pay for it in the middle of its slide.
 *
 * Render it behind an opaque sibling: it is drawn, but must never be seen.
 */
export function RichContentWarmup() {
  const [phase, setPhase] = useState<
    'waiting' | 'laying-out' | 'drawn' | 'done'
  >('waiting');

  useEffect(() => {
    if (phase === 'done') return;
    if (phase === 'waiting') {
      if (!isRichTextNativeAvailable()) return;
      let idle: number | undefined;
      const timer = setTimeout(() => {
        idle = requestIdleCallback(() => setPhase('laying-out'));
      }, START_DELAY_MS);
      return () => {
        clearTimeout(timer);
        if (idle !== undefined) cancelIdleCallback(idle);
      };
    }
    const timer = setTimeout(
      () => setPhase('done'),
      phase === 'drawn' ? DRAWN_MS : GIVE_UP_MS,
    );
    return () => clearTimeout(timer);
  }, [phase]);

  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const lineHeightScale = useSettingsStore((state) => state.lineHeightScale);
  const finish = useCallback(() => {
    setPhase('drawn');
    warmCommonGlyphs(
      createRichContentMetrics(fontSizeScale, lineHeightScale).body.fontSize,
    );
  }, [fontSizeScale, lineHeightScale]);

  if (phase === 'waiting' || phase === 'done') return null;
  return (
    <View
      style={styles.sample}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <ZhihuNativeContent
        content={SAMPLE}
        objectId="warmup"
        type="answer"
        initialContentWidth={SAMPLE_WIDTH}
        renderFallback={renderNothing}
        onLayoutReady={finish}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sample: { position: 'absolute', top: 0, left: 0, width: SAMPLE_WIDTH },
});
