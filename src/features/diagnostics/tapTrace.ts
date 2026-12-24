import type { QueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { AppState } from 'react-native';

/**
 * 临时诊断（只进自用包，不提交上游）：
 * - trace() 记录近期事件（翻页、点击、数据到达、路由），只在内存里；
 * - JS 线程卡顿时，把卡顿时长和它之前 2 秒内的事件一起存进文件，重启后仍在；
 * - 隐藏页 /stall-log 查看（adb 打开 zhihu--://stall-log）。
 */
export interface TraceEvent {
  at: number;
  text: string;
  count: number;
}

export interface StallRecord {
  at: number;
  duration: number;
  route: string;
  before: string[];
}

const MAX_EVENTS = 300;
const MERGE_WINDOW_MS = 100;
const STALL_TICK_MS = 50;
const STALL_REPORT_MS = 200;
// 超过这个间隔多半是进程被系统挂起（锁屏、切后台），不算卡顿
const SUSPEND_GAP_MS = 10_000;
const CONTEXT_WINDOW_MS = 2_000;
const MAX_STALLS = 500;
const STALL_FILE = 'stall-log.json';

const events: TraceEvent[] = [];
let stalls: StallRecord[] = [];
let stallsLoaded = false;
let currentRoute = '';
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function formatTime(at: number) {
  const date = new Date(at);
  const pad = (value: number, width = 2) => String(value).padStart(width, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

export function trace(text: string) {
  const now = Date.now();
  const last = events[events.length - 1];
  // 同一时刻成批到达的相同记录（如一批 answer-detail）合并成一行
  if (last && last.text === text && now - last.at <= MERGE_WINDOW_MS) {
    last.count += 1;
  } else {
    events.push({ at: now, text, count: 1 });
  }
  if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
}

/** 量「松手 → 新页搭好 → 开始滑」，并数这段时间里列表卡片重画了几次。 */
let opening: {
  at: number;
  cards: number;
  marks: Map<string, number>;
  committed?: number;
} | null = null;

export function traceOpenStart() {
  opening = { at: performance.now(), cards: 0, marks: new Map() };
}

/** 第一次走到某处时离松手多久；放在组件开头就是它开始渲染的时刻。 */
export function traceOpenMark(name: string) {
  if (opening && !opening.marks.has(name))
    opening.marks.set(name, performance.now() - opening.at);
}

export function countCardRender() {
  if (opening) opening.cards += 1;
}

export function traceOpenCommitted() {
  if (opening) opening.committed ??= performance.now() - opening.at;
}

export function traceOpenMoving() {
  if (!opening) return;
  const { at, cards, committed, marks } = opening;
  opening = null;
  trace(
    `手势 打开 搭好 ${Math.round(committed ?? -1)}ms 开始滑 ${Math.round(performance.now() - at)}ms 卡片重画 ${cards} ${[...marks].map(([name, ms]) => `${name}=${Math.round(ms)}`).join(' ')}`,
  );
}

/** 最近的手势日志（新的在后），用于排查滑动返回。 */
export function formatGestureTrace() {
  const lines = events
    .filter((event) => event.text.startsWith('手势'))
    .slice(-60)
    .map(
      (event) =>
        `${formatTime(event.at)} ${event.text}${event.count > 1 ? ` ×${event.count}` : ''}`,
    );
  return lines.length ? lines.join('\n') : '暂无手势日志';
}

export function traceRoute(route: string) {
  if (route === currentRoute) return;
  currentRoute = route;
  trace(`路由 ${route}`);
}

function stallFile() {
  return new File(Paths.document, STALL_FILE);
}

function loadStalls() {
  if (stallsLoaded) return;
  stallsLoaded = true;
  try {
    const file = stallFile();
    if (!file.exists) return;
    const parsed: unknown = JSON.parse(file.textSync());
    if (Array.isArray(parsed)) stalls = parsed as StallRecord[];
  } catch {
    stalls = [];
  }
}

function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      void stallFile()
        .write(JSON.stringify(stalls))
        .catch(() => {});
    } catch {
      // 诊断写盘失败不影响使用
    }
  }, 3_000);
}

function recordStall(endAt: number, duration: number) {
  loadStalls();
  const startAt = endAt - duration;
  const before = events
    .filter((event) => event.at >= startAt - CONTEXT_WINDOW_MS)
    .map(
      (event) =>
        `${((event.at - startAt) / 1000).toFixed(2)}s ${event.text}${event.count > 1 ? ` ×${event.count}` : ''}`,
    );
  stalls.push({ at: startAt, duration, route: currentRoute, before });
  if (stalls.length > MAX_STALLS) stalls = stalls.slice(-MAX_STALLS);
  schedulePersist();
}

export function getStalls(): readonly StallRecord[] {
  loadStalls();
  return stalls;
}

export function clearStalls() {
  stalls = [];
  stallsLoaded = true;
  try {
    const file = stallFile();
    if (file.exists) file.delete();
  } catch {
    // ignore
  }
}

/** 卡顿汇总 + 明细（新的在前），用于隐藏页显示。 */
export function formatStallReport(records: readonly StallRecord[]) {
  if (records.length === 0) return '暂无卡顿记录';
  const durations = records.map((r) => r.duration).sort((a, b) => a - b);
  const pick = (q: number) =>
    durations[Math.min(durations.length - 1, Math.floor(durations.length * q))];
  const over = (ms: number) => durations.filter((d) => d >= ms).length;
  const first = formatTime(records[0].at);
  const last = formatTime(records[records.length - 1].at);
  const lines = [
    `共 ${records.length} 次（${first} ~ ${last}）`,
    `中位 ${pick(0.5)}ms  P90 ${pick(0.9)}ms  最长 ${durations[durations.length - 1]}ms`,
    `≥300ms ${over(300)} 次  ≥500ms ${over(500)} 次  ≥1000ms ${over(1000)} 次`,
    '',
  ];
  for (const record of [...records].reverse()) {
    lines.push(
      `■ ${formatTime(record.at)} 卡 ${record.duration}ms  @${record.route || '?'}`,
    );
    for (const line of record.before.slice(-12)) lines.push(`   ${line}`);
  }
  return lines.join('\n');
}

let monitorsStarted = false;

/** JS 线程每 50ms 打一次点，间隔明显变长说明 JS 被占住了。 */
export function startTraceMonitors(queryClient: QueryClient) {
  if (monitorsStarted) return;
  monitorsStarted = true;
  let last = Date.now();
  let active = AppState.currentState === 'active';
  AppState.addEventListener('change', (state) => {
    active = state === 'active';
    last = Date.now();
    trace(`应用 ${state}`);
  });
  setInterval(() => {
    const now = Date.now();
    const stalled = now - last - STALL_TICK_MS;
    last = now;
    if (!active || stalled < STALL_REPORT_MS || stalled > SUSPEND_GAP_MS)
      return;
    trace(`JS 卡顿 ${stalled}ms`);
    recordStall(now, stalled);
  }, STALL_TICK_MS);
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success') {
      trace(`数据到达 ${String(event.query.queryKey[0])}`);
    }
  });
}
