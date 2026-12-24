import { LinearGradient } from 'expo-linear-gradient';
import {
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { ContentActionButton } from '@/components/ContentActionButton';
import { useRuntimeThemeColors } from '@/components/Themed';
import { withAlpha } from '@/utils/colorContrast';
import { CollapseSlideView } from './CollapseSlideView';
import { CollapseMotionContext, useSlideTransform } from './collapseMotion';

export interface CollapsibleRichContentProps {
  contentKey: string;
  children: ReactNode;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  hasMore?: boolean;
  /** Paging controls stay outside the measured and clipped body. */
  footer?: ReactNode;
  /** Auxiliary information shares the toggle row and stays visible for short bodies. */
  footerContent?: ReactNode;
  expandLabel?: string;
  collapseLabel?: string;
  toggleTestID?: string;
  /** Reports how much shorter the body is when collapsed; 0 when it fits. */
  onClippedHeightChange?: (height: number) => void;
}

/**
 * Clip the rendered body without rewriting its text or rebuilding it on toggle.
 *
 * While the rows below glide to their new place, the clipped area moves with
 * them and the body moves back by the same amount: text appears or disappears
 * at the edge of whatever follows it, and no line of it moves.
 */
export function CollapsibleRichContent({
  contentKey,
  children,
  expanded,
  onExpandedChange,
  hasMore = false,
  footer,
  footerContent,
  expandLabel = '展开回答',
  collapseLabel = '收起回答',
  toggleTestID = 'collapsible-rich-content-toggle',
  onClippedHeightChange,
}: CollapsibleRichContentProps) {
  const colors = useRuntimeThemeColors();
  const { slide, viewportRef } = useContext(CollapseMotionContext);
  const clip = useSlideTransform(slide);
  const text = useSlideTransform(slide, -1);
  // How far below its final edge the clipped area starts.
  const reserve = Math.max(0, slide?.from ?? 0);
  const { height } = useWindowDimensions();
  const previewHeight = Math.min(320, Math.max(180, height * 0.4));
  const epoch = useMemo(() => ({ contentKey }), [contentKey]);
  const currentEpoch = useRef(epoch);
  currentEpoch.current = epoch;
  const [viewport, setViewport] = useState<{
    epoch: typeof epoch;
    width: number;
  } | null>(null);
  const [measurement, setMeasurement] = useState<{
    epoch: typeof epoch;
    latestWidth: number;
    heights: ReadonlyMap<number, number>;
  } | null>(null);
  const viewportWidth = viewport?.epoch === epoch ? viewport.width : null;
  const measuredHeight =
    measurement?.epoch === epoch
      ? (measurement.heights.get(viewportWidth ?? measurement.latestWidth) ??
        null)
      : null;
  // Avoid hiding a final short line or creating a toggle for a tiny remainder.
  const overflows =
    measuredHeight !== null && measuredHeight > previewHeight + 48;
  const clipped = !expanded && overflows;
  // The next native layout can replace a small placeholder with the entire
  // answer before its onLayout reaches JS. Keep the collapsed row bounded.
  const collapsedMaxHeight = overflows
    ? previewHeight
    : Math.max(previewHeight, measuredHeight ?? 0);
  const showToggle = overflows || hasMore;
  const clippedHeight =
    measuredHeight !== null && overflows ? measuredHeight - previewHeight : 0;
  useEffect(() => {
    onClippedHeightChange?.(clippedHeight);
  }, [clippedHeight, onClippedHeightChange]);

  return (
    <View>
      <View
        testID="collapsible-rich-content-viewport-base"
        collapsable={false}
        style={{ transform: [{ translateY: clip.base }] }}
      >
        <Animated.View
          ref={viewportRef}
          testID="collapsible-rich-content-viewport"
          collapsable={false}
          onLayout={({ nativeEvent: { layout } }) => {
            if (
              currentEpoch.current !== epoch ||
              !Number.isFinite(layout.width) ||
              layout.width <= 0
            )
              return;
            setViewport((current) =>
              current?.epoch === epoch && current.width === layout.width
                ? current
                : { epoch, width: layout.width },
            );
          }}
          style={[
            styles.viewport,
            (!expanded || slide) && { overflow: 'hidden' },
            !expanded && { maxHeight: collapsedMaxHeight + reserve },
            // Reaches above the text so that its upper edge never cuts anything.
            reserve > 0 && { marginTop: -reserve, paddingTop: reserve },
            { transform: [{ translateY: clip.moving }] },
          ]}
        >
          <Animated.View
            testID="collapsible-rich-content-text"
            collapsable={false}
            style={[styles.body, { transform: [{ translateY: text.moving }] }]}
          >
            <View
              key={contentKey}
              testID="collapsible-rich-content-body"
              accessibilityElementsHidden={clipped}
              importantForAccessibility={
                clipped ? 'no-hide-descendants' : 'auto'
              }
              onLayout={({ nativeEvent: { layout } }) => {
                if (
                  currentEpoch.current !== epoch ||
                  !Number.isFinite(layout.width) ||
                  layout.width <= 0 ||
                  !Number.isFinite(layout.height) ||
                  layout.height <= 0
                )
                  return;
                setMeasurement((current) => {
                  if (
                    current?.epoch === epoch &&
                    current.heights.get(layout.width) === layout.height
                  )
                    return current;
                  // Inner and outer layout events can arrive in either order.
                  // Retain each width until its matching viewport event arrives.
                  const heights = new Map(
                    current?.epoch === epoch ? current.heights : [],
                  );
                  heights.set(layout.width, layout.height);
                  return { epoch, latestWidth: layout.width, heights };
                });
              }}
              style={[styles.body, { transform: [{ translateY: text.base }] }]}
            >
              {children}
            </View>
          </Animated.View>
          {clipped ? (
            <LinearGradient
              testID="collapsible-rich-content-fade"
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              colors={[
                withAlpha(colors.backgroundSecondary, 0),
                colors.backgroundSecondary,
              ]}
              style={styles.fade}
            />
          ) : null}
        </Animated.View>
      </View>
      <CollapseSlideView slide={slide} testID="collapsible-rich-content-tail">
        {footer}
        {showToggle || footerContent ? (
          <View style={styles.footer}>
            {footerContent ? (
              <View style={styles.footerContent}>{footerContent}</View>
            ) : null}
            {showToggle ? (
              <ContentActionButton
                testID={toggleTestID}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityHint={clipped ? '展开后可阅读完整正文' : undefined}
                hitSlop={8}
                onPress={() => {
                  if (currentEpoch.current === epoch)
                    onExpandedChange(!expanded);
                }}
                style={styles.toggle}
              >
                <Text style={{ color: colors.link, fontSize: 13 }}>
                  {expanded ? collapseLabel : expandLabel}
                </Text>
              </ContentActionButton>
            ) : null}
          </View>
        ) : null}
      </CollapseSlideView>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    overflow: 'visible',
  },
  body: {
    flexShrink: 0,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 48,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    columnGap: 12,
    marginTop: 4,
  },
  footerContent: {
    flex: 1,
    minWidth: 0,
  },
  toggle: {
    flexShrink: 0,
    backgroundColor: 'transparent',
    paddingVertical: 6,
    // 胶囊圆角会裁到贴边的文字：左右留出 8，再用负外边距抵消，文字位置不变。
    paddingHorizontal: 8,
    marginHorizontal: -6,
  },
});
