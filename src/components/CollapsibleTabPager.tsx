import {
  type ReactNode,
  type Ref,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { View as NativeView, StyleSheet } from 'react-native';
import PagerView, {
  type PagerViewOnPageScrollEvent,
  type PagerViewRef,
} from 'react-native-pager-view';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useEvent,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BouncyButton } from '@/components/BouncyButton';
import { TopTabLabel } from '@/components/home/TopTabLabel';
import type {
  ProfileTabListHandle,
  ProfileTabListProps,
} from '@/components/profile/ProfileTabList';
import { useThemeColor, View } from '@/components/Themed';
import {
  getProfileHeaderOffset,
  getProfileSyncedOffset,
  syncOffsetsAsPageLeaves,
} from '@/utils/profileScroll';

const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

/** 交给每一页 ProfileTabList 的位置参数，原样展开即可。 */
export type CollapsibleTabListProps = Pick<
  ProfileTabListProps,
  | 'index'
  | 'label'
  | 'headerHeight'
  | 'collapseDistance'
  | 'viewportHeight'
  | 'bottomInset'
  | 'offsets'
  | 'active'
  | 'settleHeader'
> & { ref: Ref<ProfileTabListHandle> };

/**
 * 可以左右滑的标签页：头部盖在列表上面，跟着当前列表往上收，标签行收到顶就停住。
 *
 * 头部要让手指穿过去，列表才能从头部上拖动：header 里不能点的部分写
 * pointerEvents="none"，装着按钮的容器写 "box-none"。
 */
export function CollapsibleTabPager<Key extends string>({
  tabs,
  header,
  renderPage,
}: {
  tabs: readonly { key: Key; label: string }[];
  /** 还没有内容时传 null，列表等它出来量好高度再显示，不会先露出来再往下跳。 */
  header: ReactNode;
  renderPage: (
    key: Key,
    list: CollapsibleTabListProps,
    visited: boolean,
  ) => ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const activeColor = useThemeColor({}, 'link');
  const inactiveColor = useThemeColor({}, 'textSecondary');
  const borderColor = useThemeColor({}, 'border');
  const [activeIndex, setActiveIndex] = useState(0);
  const [visited, setVisited] = useState<ReadonlySet<number>>(new Set([0]));
  const [viewportHeight, setViewportHeight] = useState(0);
  // 标签行在头部里的位置就是能收起的距离。
  const [tabBar, setTabBar] = useState({ y: 0, height: 0 });
  const pagerRef = useRef<PagerViewRef>(null);
  const activeIndexRef = useRef(0);
  const lists = useRef<(ProfileTabListHandle | null)[]>([]);
  const listRefs = useMemo(
    () =>
      tabs.map((_, index) => (list: ProfileTabListHandle | null) => {
        lists.current[index] = list;
      }),
    [tabs],
  );
  const offsets = useSharedValue<number[]>(tabs.map(() => 0));
  const progress = useSharedValue(0);
  const collapseDistance = tabBar.y;
  // 翻页事件的处理函数只创建一次，要读最新的距离得放进共享值。
  const collapse = useSharedValue(0);
  useEffect(() => {
    collapse.value = collapseDistance;
  }, [collapse, collapseDistance]);

  const pageScrollHandler = useEvent<PagerViewOnPageScrollEvent>(
    (event) => {
      'worklet';
      if (event.eventName.endsWith('onPageScroll')) {
        const next = event.position + event.offset;
        const current = offsets.value;
        const synced = syncOffsetsAsPageLeaves(
          current,
          progress.value,
          next,
          collapse.value,
        );
        if (synced !== current) offsets.value = synced;
        progress.value = next;
      }
    },
    ['onPageScroll'],
  );
  const headerStyle = useAnimatedStyle(
    () => ({
      transform: [
        {
          translateY: -getProfileHeaderOffset(
            offsets.value,
            progress.value,
            collapseDistance,
          ),
        },
      ],
    }),
    [collapseDistance],
  );

  /** 换页前让其他列表停在和当前头部一致的位置，滑过去时头部不跳。 */
  const syncLists = () => {
    const source = activeIndexRef.current;
    const sourceOffset =
      lists.current[source]?.getRestingOffset() ?? offsets.value[source];
    offsets.value = offsets.value.map((offset, index) => {
      if (index === source) return offset;
      const synced = getProfileSyncedOffset(
        sourceOffset,
        offset,
        collapseDistance,
      );
      lists.current[index]?.scrollToOffset(synced);
      return synced;
    });
  };
  const visit = (index: number) =>
    setVisited((previous) =>
      previous.has(index) ? previous : new Set([...previous, index]),
    );

  return (
    <NativeView
      style={[styles.fill, styles.clip]}
      onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
    >
      <AnimatedPagerView
        ref={pagerRef}
        style={styles.fill}
        initialPage={0}
        onPageScroll={pageScrollHandler}
        onPageScrollStateChanged={(event) => {
          if (event.nativeEvent.pageScrollState === 'dragging') syncLists();
        }}
        onPageSelected={(event) => {
          const index = event.nativeEvent.position;
          activeIndexRef.current = index;
          setActiveIndex(index);
          visit(index);
        }}
      >
        {tabs.map((tab, index) => (
          <NativeView key={tab.key} collapsable={false} style={styles.fill}>
            {renderPage(
              tab.key,
              {
                ref: listRefs[index],
                index,
                label: tab.label,
                headerHeight: header ? tabBar.y + tabBar.height : 0,
                collapseDistance,
                viewportHeight,
                bottomInset: insets.bottom,
                offsets,
                active: activeIndex === index,
                settleHeader: false,
              },
              visited.has(index),
            )}
          </NativeView>
        ))}
      </AnimatedPagerView>
      {header ? (
        <Animated.View
          pointerEvents="box-none"
          style={[styles.header, headerStyle]}
        >
          <View type="surface" pointerEvents="box-none">
            {header}
            <NativeView
              accessibilityRole="tablist"
              className="flex-row"
              style={{
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: borderColor,
              }}
              onLayout={(event) => {
                const { y, height } = event.nativeEvent.layout;
                if (height > 0) setTabBar({ y, height });
              }}
            >
              {tabs.map((tab, index) => (
                <BouncyButton
                  key={tab.key}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected: activeIndex === index }}
                  onPress={() => {
                    syncLists();
                    visit(index);
                    pagerRef.current?.setPage(index);
                  }}
                  className="flex-1 py-3 items-center"
                >
                  <TopTabLabel
                    index={index}
                    label={tab.label}
                    scrollX={progress}
                    activeColor={activeColor}
                    inactiveColor={inactiveColor}
                  />
                </BouncyButton>
              ))}
              <TabIndicator
                count={tabs.length}
                progress={progress}
                color={activeColor}
              />
            </NativeView>
          </View>
        </Animated.View>
      ) : null}
    </NativeView>
  );
}

function TabIndicator({
  count,
  progress,
  color,
}: {
  count: number;
  progress: SharedValue<number>;
  color: string;
}) {
  // 整条宽度等于一个标签，位移用自身宽度的百分比，不用等量出像素。
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: `${progress.value * 100}%` }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.indicator, { width: `${100 / count}%` }, style]}
    >
      <NativeView
        className="w-8 h-[3px] rounded-full"
        style={{ backgroundColor: color }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // 头部往上收时不能盖到页面的标题栏上。
  clip: { overflow: 'hidden' },
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 },
  indicator: { position: 'absolute', bottom: 0, left: 0, alignItems: 'center' },
});
