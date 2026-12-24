import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { colors } from '@/constants/designTokens';
import {
  type ReadingBackground,
  type SurfaceStyle,
  type TextContrast,
  UNREAD_BADGE_STYLE_OPTIONS,
  type UnreadBadgeStyle,
} from '@/constants/theme';
import type { RichContentRenderer } from '@/features/rich-content';
import type {
  FilterMode,
  FilterQualityLevel,
  FilterScope,
} from '@/utils/feedFilter';
import { normalizeFeedRegexPatterns } from '@/utils/feedRegex';

export type { RichContentRenderer } from '@/features/rich-content';

// Keep startup readiness out of the persisted user preferences. A failed read
// must also release the splash screen, using the in-memory defaults.
export const useInitialSettingsReady = create<boolean>(() => false);

const settingsStorage = {
  getItem: (name: string) => SecureStore.getItemAsync(name),
  setItem: (name: string, value: string) =>
    SecureStore.setItemAsync(name, value),
  removeItem: (name: string) => SecureStore.deleteItemAsync(name),
};

/** Returns true only for a complete, well-formed 6-digit hex color like "#0084ff" */
function isValidHex(color: unknown): color is string {
  if (typeof color !== 'string') return false;
  return /^#[0-9a-fA-F]{6}$/.test(color);
}

/** Sanitize a color value: returns the color if valid, null otherwise */
function sanitizeColor(color: unknown): string | null {
  return isValidHex(color) ? color.toLowerCase() : null;
}

function normalizePersistedSettingsState(
  value: unknown,
): Record<string, unknown> {
  return value && typeof value === 'object'
    ? { ...(value as Record<string, unknown>) }
    : {};
}

const VALID_FILTER_MODES: ReadonlyArray<FilterMode> = ['collapse', 'hide'];
const VALID_QUALITY_LEVELS: ReadonlyArray<FilterQualityLevel> = [
  'loose',
  'standard',
  'strict',
];
const VALID_READING_BACKGROUNDS: ReadonlyArray<ReadingBackground> = [
  'default',
  'soft',
  'warm',
  'dim',
];
const VALID_TEXT_CONTRASTS: ReadonlyArray<TextContrast> = ['standard', 'high'];
const VALID_SURFACE_STYLES: ReadonlyArray<SurfaceStyle> = ['layered', 'flat'];
const DEFAULT_RECOMMEND_AD_INTERVAL = -10;
const DEFAULT_LARGE_SCREEN_LIST_RATIO = 1 / 3;

export type LargeScreenLayoutMode = 'auto' | 'single' | 'dual';

function normalizeLargeScreenLayoutMode(value: unknown): LargeScreenLayoutMode {
  return value === 'single' || value === 'dual' ? value : 'auto';
}

function normalizeLargeScreenListRatio(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(0.6, Math.max(0.2, value))
    : DEFAULT_LARGE_SCREEN_LIST_RATIO;
}

function normalizeFilterScope(value: unknown): FilterScope {
  return value === 'all' ? 'all' : 'recommend';
}

function isValidFilterMode(v: unknown): v is FilterMode {
  return typeof v === 'string' && (VALID_FILTER_MODES as string[]).includes(v);
}

function isValidQualityLevel(v: unknown): v is FilterQualityLevel {
  return (
    typeof v === 'string' && (VALID_QUALITY_LEVELS as string[]).includes(v)
  );
}

function isValidReadingBackground(v: unknown): v is ReadingBackground {
  return (
    typeof v === 'string' && (VALID_READING_BACKGROUNDS as string[]).includes(v)
  );
}

function isValidTextContrast(v: unknown): v is TextContrast {
  return (
    typeof v === 'string' && (VALID_TEXT_CONTRASTS as string[]).includes(v)
  );
}

function isValidSurfaceStyle(v: unknown): v is SurfaceStyle {
  return (
    typeof v === 'string' && (VALID_SURFACE_STYLES as string[]).includes(v)
  );
}

export type AnswerReadingMode = 'detail' | 'preview-list';

type AndroidFeedbackType = 'ripple' | 'opacity' | 'scale-opacity';

function resolveAndroidFeedbackType(value: unknown): AndroidFeedbackType {
  if (value === 'ripple' || value === 'opacity' || value === 'scale-opacity') {
    return value;
  }
  return Platform.OS === 'android' &&
    Platform.Version >= 24 &&
    Platform.Version <= 27
    ? 'opacity'
    : 'ripple';
}

export function getPressFeedbackMode(
  settings: Pick<
    AppSettings,
    'performanceMode' | 'enablePressFeedback' | 'androidFeedbackType'
  >,
): AndroidFeedbackType | 'none' {
  if (settings.enablePressFeedback === false) return 'none';
  if (settings.performanceMode) return 'opacity';
  return Platform.OS === 'android'
    ? resolveAndroidFeedbackType(settings.androidFeedbackType)
    : 'scale-opacity';
}

function isValidAnswerReadingMode(value: unknown): value is AnswerReadingMode {
  return value === 'detail' || value === 'preview-list';
}

/** 双击正文快捷动作；undefined 表示尚未配置，首次双击会弹出引导 Sheet。 */
export type DoubleTapAction = 'off' | 'like' | 'comments';

function isValidDoubleTapAction(value: unknown): value is DoubleTapAction {
  return value === 'off' || value === 'like' || value === 'comments';
}

function isValidUnreadBadgeStyle(value: unknown): value is UnreadBadgeStyle {
  return UNREAD_BADGE_STYLE_OPTIONS.some((option) => option.value === value);
}

function isValidRichContentRenderer(v: unknown): v is RichContentRenderer {
  return v === 'webview' || v === 'native-v2';
}

function sanitizeRecommendAdInterval(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value)
    ? value
    : DEFAULT_RECOMMEND_AD_INTERVAL;
}

export type TabKey =
  | 'following'
  | 'recommend'
  | 'local'
  | 'hot'
  | 'daily'
  | 'publish'
  | 'profile';

export interface AppSettings {
  fontSizeScale: number;
  lineHeightScale: number;
  /** 正文里中文和英文、数字之间留一点空，只影响显示。 */
  autoSpacing: boolean;
  primaryColor: string | null;
  readingBackground: ReadingBackground;
  textContrast: TextContrast;
  surfaceStyle: SurfaceStyle;
  /** 固定竖屏，不跟随系统旋转。 */
  lockPortrait: boolean;
  /** 下载的视频存到哪个目录（安卓的目录授权地址）；null 表示存进相册。 */
  videoDirectory: string | null;
  visibleTabs: TabKey[];
  defaultTab: TabKey;
  localCityName: string | null;
  borderRadius: number;
  richContentRenderer: RichContentRenderer;
  /** 正文图片加载作者上传的原文件（知乎提供时），不带知乎水印。 */
  removeImageWatermark: boolean;
  imageLoadingMode: 'auto' | 'manual';
  /** 显示正文中的评论划线和气泡，并允许单击划线打开段落菜单。 */
  enableSegmentTap: boolean;
  /** 评论里点「查看全部回复」：原地展开，或者直接进回复页。 */
  expandRepliesInline: boolean;
  /** 点击回答卡片后的阅读方式；列表入口始终使用普通卡片。 */
  answerReadingMode: AnswerReadingMode;
  /** 重新打开内容时回到上次读到的位置。 */
  rememberReadingPosition: boolean;
  /**
   * 双击回答/文章/想法正文的动作；未配置(undefined)时首次双击弹出引导 Sheet。
   * 三处内容共用同一设置。
   */
  doubleTapAction?: DoubleTapAction;
  enablePrivateMessaging: boolean;
  /** 简化信息流卡片与按压效果。 */
  performanceMode: boolean;
  /** 是否开启按压时的水波纹、缩放与透明度变化 */
  enablePressFeedback: boolean;
  /** 仅透明度和缩放模式按压时的不透明度 (0.5 ~ 1.0) */
  pressOpacity: number;
  /** 缩放模式按压时的缩放比例 (0.88 ~ 1.0) */
  pressScale: number;
  /** Android 按压时使用水波纹、透明度或缩放反馈。 */
  androidFeedbackType: AndroidFeedbackType;
  /** Android 单栏侧滑返回时预览上一页。 */
  androidPredictiveBackEnabled: boolean;
  /** Android 单栏在白名单页面左右滑动返回上一页。 */
  androidSwipeBackEnabled: boolean;
  /** 是否开启应用内震动反馈 */
  enableHapticFeedback: boolean;
  /** 关注动态、消息通知与私信的未读角标样式 */
  unreadBadgeStyle: UnreadBadgeStyle;
  /** iOS 是否使用系统原生界面与底部 Tab（iOS 26+ 显示 Liquid Glass） */
  useNativeIOSBottomTabs: boolean;
  /** 自动跟随窗口宽度，或固定使用单栏、双栏。 */
  largeScreenLayoutMode: LargeScreenLayoutMode;
  /** 双栏中列表占可用宽度的比例。 */
  largeScreenListRatio: number;
  /** 是否开启浏览历史记录 */
  enableBrowseHistory: boolean;
  /** 列表预加载：提前请求下一页并多渲染一段屏外内容 */
  enableListPreload: boolean;
  /** 多页同时加载：可预知下一页地址的列表一次请求多页 */
  enableParallelPaging: boolean;
  /** 是否在本地记录并过滤近期看过的推荐内容 */
  enableLocalFeedDedup: boolean;
  /** 是否在冷启动时保留上次的推荐流内容 */
  enableFeedCacheOnLaunch: boolean;
  /** 推荐请求是否附加 desktop=true */
  recommendRequestIncludeDesktop: boolean;
  /** 推荐请求是否附加 ad_interval */
  recommendRequestIncludeAdInterval: boolean;
  /** 推荐请求的 ad_interval 值 */
  recommendRequestAdInterval: number;

  // —— 本地内容过滤（见 utils/feedFilter.ts）——
  /** 本地广告与内容过滤总开关，默认开启。 */
  enableLocalFeedFilter: boolean;
  /** 针对完整正文纯文本的自定义正则表达式规则。 */
  filterRegexPatterns: string[];
  /** 被过滤内容的展示方式：折叠占位（默认）或直接隐藏。 */
  filterMode: FilterMode;
  filterScope: FilterScope;
  /** 折叠模式下是否在占位行上显示原因文案（仅折叠模式有载体）。 */
  filterShowReason: boolean;
  // 推广 / 营销类开关型规则
  /** answer_type === 'PAID' 或 paid_info != null（知乎盐选付费内容） */
  filterBlockPaid: boolean;
  /** 正文含 xg.zhihu.com（知乎广告平台推流） */
  filterBlockAdPlatform: boolean;
  /** 正文含 d.zhihu.com / data-edu-card-id（知乎学堂课程卡片） */
  filterBlockZhihuSchool: boolean;
  /** 正文含 mp.weixin.qq.com（微信公众号引流文章） */
  filterBlockWeChat: boolean;
  /** is_labeled（带推广标记的内容）；默认关闭。 */
  filterBlockLabeled: boolean;
  /** author.is_org（机构号发布的内容；默认放行，机构号也有正经内容） */
  filterBlockOrgAuthor: boolean;
  /** author.is_advertiser（广告主发布的内容） */
  filterBlockAdvertiser: boolean;
  /** 过滤回答预览中插在同一问题回答之间的其他问题回答。 */
  filterBlockInsertedAnswer: boolean;
  // 内容质量过滤
  /** 质量过滤开关，与上面推广开关独立，默认关闭。 */
  filterEnableQuality: boolean;
  /** 三档强度阈值，驱动四类内容的组合条件（详见 utils/feedFilter.ts）。 */
  filterQualityLevel: FilterQualityLevel;
  // 豁免
  /** 关注作者的内容永不过滤（质量规则的内建豁免依据） */
  filterKeepFollowing: boolean;
  /** 我关注的人赞过的内容永不过滤 */
  filterKeepUpvotedByFollowee: boolean;
}

interface SettingsState extends AppSettings {
  updateSettings: (settings: Partial<AppSettings>) => void;
  resetSettings: () => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  fontSizeScale: 1.0,
  lineHeightScale: 1.5,
  autoSpacing: true,
  primaryColor: colors.light.primary,
  readingBackground: 'default',
  textContrast: 'standard',
  surfaceStyle: 'layered',
  lockPortrait: false,
  videoDirectory: null,
  visibleTabs: ['following', 'recommend', 'hot', 'daily', 'publish', 'profile'],
  defaultTab: 'recommend',
  localCityName: null,
  borderRadius: 12,
  richContentRenderer: 'native-v2',
  removeImageWatermark: true,
  imageLoadingMode: 'auto',
  enableSegmentTap: true,
  expandRepliesInline: true,
  answerReadingMode: 'detail',
  rememberReadingPosition: false,
  doubleTapAction: undefined,
  enablePrivateMessaging: false,
  performanceMode: false,
  enablePressFeedback: true,
  pressOpacity: 0.82,
  pressScale: 0.98,
  androidFeedbackType: resolveAndroidFeedbackType(undefined),
  androidPredictiveBackEnabled: true,
  androidSwipeBackEnabled: true,
  enableHapticFeedback: true,
  unreadBadgeStyle: 'count',
  useNativeIOSBottomTabs: true,
  largeScreenLayoutMode: 'auto',
  largeScreenListRatio: DEFAULT_LARGE_SCREEN_LIST_RATIO,
  enableBrowseHistory: true,
  enableListPreload: false,
  enableParallelPaging: false,
  enableLocalFeedDedup: false,
  enableFeedCacheOnLaunch: false,
  recommendRequestIncludeDesktop: true,
  recommendRequestIncludeAdInterval: true,
  recommendRequestAdInterval: DEFAULT_RECOMMEND_AD_INTERVAL,
  enableLocalFeedFilter: true,
  filterRegexPatterns: [],
  filterMode: 'collapse',
  filterScope: 'recommend',
  filterShowReason: true,
  filterBlockPaid: true,
  filterBlockAdPlatform: true,
  filterBlockZhihuSchool: true,
  filterBlockWeChat: true,
  filterBlockLabeled: false,
  filterBlockOrgAuthor: false,
  filterBlockAdvertiser: true,
  filterBlockInsertedAnswer: false,
  filterEnableQuality: false,
  filterQualityLevel: 'standard',
  filterKeepFollowing: true,
  filterKeepUpvotedByFollowee: true,
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      updateSettings: (newSettings) =>
        set((state) => {
          const nextSettings = { ...state, ...newSettings };
          // 兜底：确保"我的"页面始终可见
          if (
            nextSettings.visibleTabs &&
            !nextSettings.visibleTabs.includes('profile')
          ) {
            nextSettings.visibleTabs = [...nextSettings.visibleTabs, 'profile'];
          }
          // 兜底：若 defaultTab 不在 visibleTabs 中，自动重置为第一个可见 Tab
          if (
            nextSettings.visibleTabs &&
            !nextSettings.visibleTabs.includes(nextSettings.defaultTab)
          ) {
            nextSettings.defaultTab =
              nextSettings.visibleTabs[0] || 'recommend';
          }
          // 兜底：非法 hex 颜色退回默认（null）
          nextSettings.primaryColor = sanitizeColor(nextSettings.primaryColor);
          if (!isValidReadingBackground(nextSettings.readingBackground)) {
            nextSettings.readingBackground = 'default';
          }
          if (!isValidTextContrast(nextSettings.textContrast)) {
            nextSettings.textContrast = 'standard';
          }
          if (!isValidSurfaceStyle(nextSettings.surfaceStyle)) {
            nextSettings.surfaceStyle = 'layered';
          }
          if (!isValidAnswerReadingMode(nextSettings.answerReadingMode)) {
            nextSettings.answerReadingMode = 'detail';
          }
          if (!isValidRichContentRenderer(nextSettings.richContentRenderer)) {
            nextSettings.richContentRenderer = 'native-v2';
          }
          if (typeof nextSettings.removeImageWatermark !== 'boolean') {
            nextSettings.removeImageWatermark = true;
          }
          if (nextSettings.imageLoadingMode !== 'manual') {
            nextSettings.imageLoadingMode = 'auto';
          }
          if (typeof nextSettings.enableSegmentTap !== 'boolean') {
            nextSettings.enableSegmentTap = true;
          }
          if (
            nextSettings.doubleTapAction !== undefined &&
            !isValidDoubleTapAction(nextSettings.doubleTapAction)
          ) {
            nextSettings.doubleTapAction = undefined;
          }
          if (typeof nextSettings.enablePressFeedback !== 'boolean') {
            nextSettings.enablePressFeedback = true;
          }
          nextSettings.performanceMode = nextSettings.performanceMode === true;
          nextSettings.androidFeedbackType = resolveAndroidFeedbackType(
            nextSettings.androidFeedbackType,
          );
          nextSettings.androidPredictiveBackEnabled =
            nextSettings.androidPredictiveBackEnabled !== false;
          nextSettings.androidSwipeBackEnabled =
            nextSettings.androidSwipeBackEnabled !== false;
          nextSettings.largeScreenLayoutMode = normalizeLargeScreenLayoutMode(
            nextSettings.largeScreenLayoutMode,
          );
          nextSettings.largeScreenListRatio = normalizeLargeScreenListRatio(
            nextSettings.largeScreenListRatio,
          );
          if (!isValidUnreadBadgeStyle(nextSettings.unreadBadgeStyle)) {
            nextSettings.unreadBadgeStyle = 'count';
          }
          if (typeof nextSettings.enableListPreload !== 'boolean') {
            nextSettings.enableListPreload = false;
          }
          if (typeof nextSettings.enableParallelPaging !== 'boolean') {
            nextSettings.enableParallelPaging = false;
          }
          if (typeof nextSettings.useNativeIOSBottomTabs !== 'boolean') {
            nextSettings.useNativeIOSBottomTabs = true;
          }
          if (
            typeof nextSettings.recommendRequestIncludeDesktop !== 'boolean'
          ) {
            nextSettings.recommendRequestIncludeDesktop = true;
          }
          if (
            typeof nextSettings.recommendRequestIncludeAdInterval !== 'boolean'
          ) {
            nextSettings.recommendRequestIncludeAdInterval = true;
          }
          nextSettings.recommendRequestAdInterval = sanitizeRecommendAdInterval(
            nextSettings.recommendRequestAdInterval,
          );
          // 兜底：过滤 union 字段写入非枚举值时退回默认
          if (typeof nextSettings.enableLocalFeedFilter !== 'boolean') {
            nextSettings.enableLocalFeedFilter = true;
          }
          nextSettings.filterBlockInsertedAnswer =
            nextSettings.filterBlockInsertedAnswer === true;
          if ('filterRegexPatterns' in newSettings) {
            const patterns = normalizeFeedRegexPatterns(
              newSettings.filterRegexPatterns,
            );
            const previousPatterns = state.filterRegexPatterns;
            // Feed memoization and the compiled-regex cache use array identity.
            nextSettings.filterRegexPatterns =
              patterns.length === previousPatterns.length &&
              patterns.every(
                (pattern, index) => pattern === previousPatterns[index],
              )
                ? previousPatterns
                : patterns;
          }
          nextSettings.filterScope = normalizeFilterScope(
            nextSettings.filterScope,
          );
          if (!isValidFilterMode(nextSettings.filterMode)) {
            nextSettings.filterMode = 'collapse';
          }
          if (!isValidQualityLevel(nextSettings.filterQualityLevel)) {
            nextSettings.filterQualityLevel = 'standard';
          }
          return nextSettings;
        }),
      resetSettings: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'zhihu-settings-storage',
      storage: createJSONStorage(() => settingsStorage),
      // v28: upstream v27 (filterScope) plus this fork's list preloading and
      // parallel paging (the fork used v25/v27 for these as upstream advanced).
      version: 28,
      onRehydrateStorage: () => () => useInitialSettingsReady.setState(true),
      migrate: (rawPersistedState: unknown, version: number) => {
        const persistedState =
          normalizePersistedSettingsState(rawPersistedState);
        // 清理历史脏数据：null 或非法 hex 都退回默认蓝
        const sanitized = sanitizeColor(persistedState?.primaryColor);
        persistedState.primaryColor = sanitized ?? colors.light.primary;

        // 升级到 v3 时兜底新增的按压反馈参数
        if (version < 3) {
          persistedState.pressOpacity = persistedState.pressOpacity ?? 0.82;
          persistedState.pressScale = persistedState.pressScale ?? 0.98;
        }

        // v25 keeps saved feedback styles and picks a device default if unset.
        persistedState.androidFeedbackType = resolveAndroidFeedbackType(
          persistedState.androidFeedbackType,
        );
        // v26 adds an opt-in mode independent of the saved feedback preference.
        persistedState.performanceMode =
          version >= 26 && persistedState.performanceMode === true;

        if (version < 5) {
          persistedState.enableBrowseHistory =
            persistedState.enableBrowseHistory ?? true;
        }

        if (version < 6) {
          persistedState.enableLocalFeedDedup =
            persistedState.enableLocalFeedDedup ?? false;
        }

        if (version < 7) {
          persistedState.enableFeedCacheOnLaunch =
            persistedState.enableFeedCacheOnLaunch ?? false;
        }

        if (version < 11) {
          persistedState.recommendRequestIncludeDesktop =
            persistedState.recommendRequestIncludeDesktop ?? true;
          persistedState.recommendRequestIncludeAdInterval =
            persistedState.recommendRequestIncludeAdInterval ?? true;
          persistedState.recommendRequestAdInterval =
            sanitizeRecommendAdInterval(
              persistedState.recommendRequestAdInterval,
            );
        }

        // 升级到 v8 时兜底本地内容过滤字段
        if (version < 8) {
          persistedState.filterMode = isValidFilterMode(
            persistedState.filterMode,
          )
            ? persistedState.filterMode
            : 'collapse';
          persistedState.filterShowReason =
            persistedState.filterShowReason ?? true;
          persistedState.filterBlockPaid =
            persistedState.filterBlockPaid ?? true;
          persistedState.filterBlockAdPlatform =
            persistedState.filterBlockAdPlatform ?? true;
          persistedState.filterBlockZhihuSchool =
            persistedState.filterBlockZhihuSchool ?? true;
          persistedState.filterBlockWeChat =
            persistedState.filterBlockWeChat ?? true;
          persistedState.filterBlockLabeled =
            persistedState.filterBlockLabeled ?? false;
          persistedState.filterBlockOrgAuthor =
            persistedState.filterBlockOrgAuthor ?? false;
          persistedState.filterBlockAdvertiser =
            persistedState.filterBlockAdvertiser ?? true;
          persistedState.filterEnableQuality =
            persistedState.filterEnableQuality ?? false;
          persistedState.filterQualityLevel = isValidQualityLevel(
            persistedState.filterQualityLevel,
          )
            ? persistedState.filterQualityLevel
            : 'standard';
          persistedState.filterKeepFollowing =
            persistedState.filterKeepFollowing ?? true;
          persistedState.filterKeepUpvotedByFollowee =
            persistedState.filterKeepUpvotedByFollowee ?? true;
        }

        if (version < 9) {
          persistedState.enableHapticFeedback =
            persistedState.enableHapticFeedback ?? true;
        }

        if (version < 12) {
          persistedState.useNativeIOSBottomTabs =
            persistedState.useNativeIOSBottomTabs ?? true;
        }

        persistedState.readingBackground = isValidReadingBackground(
          persistedState.readingBackground,
        )
          ? persistedState.readingBackground
          : 'default';
        persistedState.textContrast = isValidTextContrast(
          persistedState.textContrast,
        )
          ? persistedState.textContrast
          : 'standard';
        persistedState.surfaceStyle = isValidSurfaceStyle(
          persistedState.surfaceStyle,
        )
          ? persistedState.surfaceStyle
          : 'layered';
        persistedState.recommendRequestIncludeDesktop =
          typeof persistedState.recommendRequestIncludeDesktop === 'boolean'
            ? persistedState.recommendRequestIncludeDesktop
            : true;
        persistedState.recommendRequestIncludeAdInterval =
          typeof persistedState.recommendRequestIncludeAdInterval === 'boolean'
            ? persistedState.recommendRequestIncludeAdInterval
            : true;
        persistedState.recommendRequestAdInterval = sanitizeRecommendAdInterval(
          persistedState.recommendRequestAdInterval,
        );

        // v15 removes RNRH. Preserve WebView/native choices and migrate classic
        // or unset choices to tiqian-super-mini; keep legacy WebView preference.
        persistedState.richContentRenderer = isValidRichContentRenderer(
          persistedState.richContentRenderer,
        )
          ? persistedState.richContentRenderer
          : persistedState.useWebView === true
            ? 'webview'
            : 'native-v2';
        delete persistedState.useWebView;

        // v14 adds a visual-feedback switch without changing existing styles.
        persistedState.enablePressFeedback =
          typeof persistedState.enablePressFeedback === 'boolean'
            ? persistedState.enablePressFeedback
            : true;

        // v16 adds the destination mode; existing entries continue to detail.
        persistedState.answerReadingMode = isValidAnswerReadingMode(
          persistedState.answerReadingMode,
        )
          ? persistedState.answerReadingMode
          : 'detail';

        // v17 adds custom regex rules and enables filtering for unset choices.
        persistedState.enableLocalFeedFilter =
          typeof persistedState.enableLocalFeedFilter === 'boolean'
            ? persistedState.enableLocalFeedFilter
            : true;
        persistedState.filterRegexPatterns = normalizeFeedRegexPatterns(
          persistedState.filterRegexPatterns,
        );

        // v18 leaves missing or invalid double-tap actions unset for first-use setup.
        persistedState.doubleTapAction = isValidDoubleTapAction(
          persistedState.doubleTapAction,
        )
          ? persistedState.doubleTapAction
          : undefined;

        // v23 keeps the old switch's explicit choice, including off on tablets.
        const oldLayout = persistedState.enableLargeScreenLayout;
        if (version < 23 && typeof oldLayout === 'boolean') {
          persistedState.largeScreenLayoutMode = oldLayout ? 'dual' : 'single';
        } else {
          persistedState.largeScreenLayoutMode = normalizeLargeScreenLayoutMode(
            persistedState.largeScreenLayoutMode,
          );
        }
        delete persistedState.enableLargeScreenLayout;
        persistedState.largeScreenListRatio = normalizeLargeScreenListRatio(
          persistedState.largeScreenListRatio,
        );
        // v24 enables predictive back for existing installations.
        persistedState.androidPredictiveBackEnabled =
          persistedState.androidPredictiveBackEnabled !== false;
        persistedState.androidSwipeBackEnabled =
          persistedState.androidSwipeBackEnabled !== false;
        // v21 adds unread badge styles; existing installs keep red counts.
        persistedState.unreadBadgeStyle = isValidUnreadBadgeStyle(
          persistedState.unreadBadgeStyle,
        )
          ? persistedState.unreadBadgeStyle
          : 'count';

        // v20 adds watermark removal, on by default as body images already were.
        persistedState.removeImageWatermark =
          typeof persistedState.removeImageWatermark === 'boolean'
            ? persistedState.removeImageWatermark
            : true;
        persistedState.imageLoadingMode =
          persistedState.imageLoadingMode === 'manual' ? 'manual' : 'auto';
        persistedState.enableSegmentTap =
          typeof persistedState.enableSegmentTap === 'boolean'
            ? persistedState.enableSegmentTap
            : true;
        // fork（v25 起）的列表预加载，默认关闭。
        persistedState.enableListPreload =
          persistedState.enableListPreload === true;
        // fork（v25 起）的多页同时加载，默认关闭。
        persistedState.enableParallelPaging =
          persistedState.enableParallelPaging === true;

        // v27 默认只过滤首页推荐，保留已保存的合法范围。
        persistedState.filterScope = normalizeFilterScope(
          persistedState.filterScope,
        );
        persistedState.filterBlockInsertedAnswer =
          persistedState.filterBlockInsertedAnswer === true;

        return persistedState as unknown as SettingsState;
      },
    },
  ),
);
