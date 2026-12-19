import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Platform, View as RNView, StyleSheet } from 'react-native';
import { BouncyButton } from '@/components/BouncyButton';
import { Section, SettingItem, SettingOptions } from '@/components/SettingItem';
import { Text, useThemeColor } from '@/components/Themed';
import { ThemedSwitch } from '@/components/ThemedSwitch';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import {
  getPressFeedbackMode,
  type TabKey,
  useSettingsStore,
} from '@/store/useSettingsStore';

const LAYOUT_OPTIONS = [
  { value: 'auto', label: '自动' },
  { value: 'single', label: '单栏' },
  { value: 'dual', label: '双栏' },
] as const;

const ANDROID_FEEDBACK_OPTIONS = [
  { value: 'ripple', label: '水波纹' },
  { value: 'opacity', label: '仅透明度' },
  { value: 'scale-opacity', label: '缩放' },
] as const;

// 首页分区显示在首页顶部的分区栏里，底部导航栏只有首页、发布和我的
const TAB_SECTIONS: readonly {
  title: string;
  tabs: readonly TabKey[];
  hint: string;
}[] = [
  {
    title: '首页顶部分区',
    tabs: ['following', 'recommend', 'local', 'hot', 'daily'],
    hint: '这些分区显示在首页顶部的分区栏里，左右滑动切换。',
  },
  {
    title: '底部导航栏',
    tabs: ['publish', 'profile'],
    hint: '首页始终显示。iPhone 的底部导航栏最多容纳 5 个标签，所以分区放在首页顶部。',
  },
];

export function NavigationInteractionSettings() {
  const colorScheme = useColorScheme() ?? 'light';
  const tintColor = useThemeColor({}, 'primary');
  const previewBackground = useThemeColor({}, 'primary_26');
  const settings = useSettingsStore();
  const feedback = getPressFeedbackMode(settings);
  const {
    androidFeedbackType,
    androidPredictiveBackEnabled,
    androidSwipeBackEnabled,
    defaultTab,
    enableHapticFeedback,
    largeScreenLayoutMode,
    enablePressFeedback,
    localCityName,
    performanceMode,
    pressOpacity,
    pressScale,
    updateSettings,
    useNativeIOSBottomTabs,
    visibleTabs,
  } = settings;

  const tabLabels: Record<TabKey, string> = {
    following: '关注',
    recommend: '推荐',
    local: localCityName || '同城',
    hot: '热榜',
    daily: '日报',
    publish: '发布',
    profile: '我的',
  };

  const toggleTab = (tab: TabKey) => {
    if (tab === 'profile') return;
    updateSettings({
      visibleTabs: visibleTabs.includes(tab)
        ? visibleTabs.filter((item) => item !== tab)
        : [...visibleTabs, tab],
    });
  };

  return (
    <>
      <Section title="双栏布局（试验性）" colorScheme={colorScheme}>
        <SettingItem
          label="布局模式"
          icon="grid-outline"
          colorScheme={colorScheme}
          stacked
        >
          <SettingOptions
            accessibilityLabel="布局模式"
            options={LAYOUT_OPTIONS}
            value={largeScreenLayoutMode}
            onChange={(value) =>
              updateSettings({ largeScreenLayoutMode: value })
            }
            fill
          />
        </SettingItem>
        <Text type="secondary" style={styles.feedbackHint}>
          自动模式在宽窗口并排显示列表与详情，窗口变窄时切回单栏。长按分隔线再拖动可调整栏宽。点详情顶部的展开按钮可暂时隐藏列表，再点一次恢复。切换时保留返回记录。
          {Platform.OS === 'ios'
            ? ' iOS 切换布局时页面会重新加载，滚动位置等临时状态可能重置。'
            : ' 切换时保留当前页面状态。'}
        </Text>
      </Section>

      {Platform.OS === 'android' ? (
        <Section title="返回手势" colorScheme={colorScheme}>
          <SettingItem
            label="滑动返回"
            icon="swap-horizontal-outline"
            colorScheme={colorScheme}
          >
            <ThemedSwitch
              accessibilityLabel="滑动返回"
              accessibilityHint="在问题页和回答页，左右滑动屏幕任意位置可返回上一页"
              value={androidSwipeBackEnabled}
              onValueChange={(value) =>
                updateSettings({ androidSwipeBackEnabled: value })
              }
            />
          </SettingItem>
          <Text type="secondary" style={styles.feedbackHint}>
            在问题页和回答页，从屏幕任意位置左右滑动可返回上一页。能左右切换回答时，只有打开的那个回答可以右滑返回。
          </Text>
          {Platform.Version >= 34 ? (
            <>
              <SettingItem
                label="预测性返回"
                icon="arrow-back-outline"
                colorScheme={colorScheme}
              >
                <ThemedSwitch
                  accessibilityLabel="预测性返回"
                  accessibilityHint="单栏浏览时，从屏幕边缘滑动可预览上一页"
                  value={androidPredictiveBackEnabled}
                  onValueChange={(value) =>
                    updateSettings({ androidPredictiveBackEnabled: value })
                  }
                />
              </SettingItem>
              <Text type="secondary" style={styles.feedbackHint}>
                单栏浏览时，使用 Android
                系统返回手势可预览上一页，往回拖可取消。
              </Text>
            </>
          ) : null}
        </Section>
      ) : null}

      {Platform.OS === 'ios' ? (
        <Section title="界面材质" colorScheme={colorScheme}>
          <SettingItem
            label="iOS 26+ 液态玻璃"
            icon="sparkles-outline"
            colorScheme={colorScheme}
          >
            <ThemedSwitch
              accessibilityLabel="iOS 26+ 液态玻璃"
              accessibilityHint="开启后，在支持的设备上为导航栏、悬浮操作栏、返回控件及底部标签栏启用系统原生液态玻璃材质"
              value={useNativeIOSBottomTabs}
              onValueChange={(value) =>
                updateSettings({ useNativeIOSBottomTabs: value })
              }
            />
          </SettingItem>
          <Text type="secondary" style={styles.feedbackHint}>
            在 iOS 26+ 设备上启用系统原生 Liquid Glass
            液态玻璃材质与原生标签栏；关闭后使用经典自绘界面与磨砂毛玻璃。
          </Text>
        </Section>
      ) : null}

      {TAB_SECTIONS.map((section) => (
        <Section
          key={section.title}
          title={section.title}
          colorScheme={colorScheme}
        >
          {section.tabs.map((tab) => (
            <SettingItem
              key={tab}
              label={tabLabels[tab]}
              icon={tab === 'profile' ? 'person-outline' : 'albums-outline'}
              colorScheme={colorScheme}
            >
              <ThemedSwitch
                value={visibleTabs.includes(tab)}
                onValueChange={() => toggleTab(tab)}
                disabled={tab === 'profile'}
              />
            </SettingItem>
          ))}
          <Text type="secondary" style={styles.feedbackHint}>
            {section.hint}
          </Text>
        </Section>
      ))}

      <Section title="默认启动页" colorScheme={colorScheme}>
        <RNView style={styles.chipGrid}>
          {visibleTabs.map((tab) => {
            const selected = defaultTab === tab;
            return (
              <ChoiceChip
                key={tab}
                label={tabLabels[tab]}
                selected={selected}
                colorScheme={colorScheme}
                tintColor={tintColor}
                onPress={() => updateSettings({ defaultTab: tab })}
              />
            );
          })}
        </RNView>
      </Section>

      <Section title="按压反馈" colorScheme={colorScheme}>
        <SettingItem
          label="震动反馈"
          icon="phone-portrait-outline"
          colorScheme={colorScheme}
        >
          <ThemedSwitch
            value={enableHapticFeedback}
            onValueChange={(value) =>
              updateSettings({ enableHapticFeedback: value })
            }
          />
        </SettingItem>

        <SettingItem
          label="视觉反馈"
          icon="sparkles-outline"
          colorScheme={colorScheme}
        >
          <ThemedSwitch
            accessibilityLabel="视觉反馈"
            value={enablePressFeedback}
            onValueChange={(value) =>
              updateSettings({ enablePressFeedback: value })
            }
          />
        </SettingItem>
        <Text type="secondary" style={styles.feedbackHint}>
          {performanceMode && enablePressFeedback
            ? '性能模式使用仅透明度反馈，关闭性能模式后恢复原来的按压样式。'
            : '关闭后无水波纹、缩放和透明度变化。震动由上方开关单独控制。'}
        </Text>

        {enablePressFeedback &&
        !performanceMode &&
        Platform.OS === 'android' ? (
          <SettingItem
            label="反馈样式"
            icon="hardware-chip-outline"
            colorScheme={colorScheme}
            stacked
          >
            <SettingOptions
              accessibilityLabel="反馈样式"
              options={ANDROID_FEEDBACK_OPTIONS}
              value={androidFeedbackType}
              fill
              onChange={(value) =>
                updateSettings({ androidFeedbackType: value })
              }
            />
          </SettingItem>
        ) : null}

        {feedback === 'opacity' || feedback === 'scale-opacity' ? (
          <StepperSetting
            label="按压不透明度"
            icon="contrast-outline"
            value={pressOpacity.toFixed(2)}
            colorScheme={colorScheme}
            onDecrease={() =>
              updateSettings({
                pressOpacity: Math.max(
                  0.5,
                  Number((pressOpacity - 0.05).toFixed(2)),
                ),
              })
            }
            onIncrease={() =>
              updateSettings({
                pressOpacity: Math.min(
                  1,
                  Number((pressOpacity + 0.05).toFixed(2)),
                ),
              })
            }
          />
        ) : null}
        {feedback === 'scale-opacity' ? (
          <StepperSetting
            label="按压缩放比例"
            icon="expand-outline"
            value={pressScale.toFixed(2)}
            colorScheme={colorScheme}
            onDecrease={() =>
              updateSettings({
                pressScale: Math.max(
                  0.88,
                  Number((pressScale - 0.01).toFixed(2)),
                ),
              })
            }
            onIncrease={() =>
              updateSettings({
                pressScale: Math.min(1, Number((pressScale + 0.01).toFixed(2))),
              })
            }
          />
        ) : null}

        <SettingItem
          label="实时预览"
          icon="play-circle-outline"
          colorScheme={colorScheme}
        >
          <BouncyButton
            hapticFeedback
            style={[
              styles.previewButton,
              { backgroundColor: previewBackground },
            ]}
          >
            <Text style={[styles.previewText, { color: tintColor }]}>
              按我测试
            </Text>
          </BouncyButton>
        </SettingItem>
      </Section>
    </>
  );
}

function ChoiceChip({
  colorScheme,
  label,
  onPress,
  selected,
  tintColor,
}: {
  colorScheme: 'light' | 'dark';
  label: string;
  onPress: () => void;
  selected: boolean;
  tintColor: string;
}) {
  return (
    <BouncyButton
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected
            ? tintColor
            : Colors[colorScheme].backgroundTertiary,
        },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          selected && {
            color: Colors[colorScheme].onPrimary,
            fontWeight: '700',
          },
        ]}
      >
        {label}
      </Text>
    </BouncyButton>
  );
}

function StepperSetting({
  colorScheme,
  icon,
  label,
  onDecrease,
  onIncrease,
  value,
}: {
  colorScheme: 'light' | 'dark';
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onDecrease: () => void;
  onIncrease: () => void;
  value: string;
}) {
  return (
    <SettingItem label={label} icon={icon} colorScheme={colorScheme}>
      <RNView style={styles.stepper}>
        <StepperButton
          icon="remove"
          colorScheme={colorScheme}
          onPress={onDecrease}
        />
        <Text style={styles.stepperValue}>{value}</Text>
        <StepperButton
          icon="add"
          colorScheme={colorScheme}
          onPress={onIncrease}
        />
      </RNView>
    </SettingItem>
  );
}

function StepperButton({
  colorScheme,
  icon,
  onPress,
}: {
  colorScheme: 'light' | 'dark';
  icon: 'add' | 'remove';
  onPress: () => void;
}) {
  return (
    <BouncyButton
      onPress={onPress}
      style={[
        styles.stepperButton,
        { backgroundColor: Colors[colorScheme].backgroundTertiary },
      ]}
    >
      <Ionicons name={icon} size={18} color={Colors[colorScheme].text} />
    </BouncyButton>
  );
}

const styles = StyleSheet.create({
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    padding: 16,
  },
  feedbackHint: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 12,
    lineHeight: 18,
  },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  chipText: { fontSize: 14 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepperButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    width: 50,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
  },
  previewButton: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
  },
  previewText: { fontSize: 13, fontWeight: '700' },
});
