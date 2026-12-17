import type { QueryClient } from '@tanstack/react-query';

/**
 * 临时诊断：记录底部栏点击前后发生的事，排查「切换后 1–2 秒内点击无效」。
 * 只进自用包，不提交上游。
 */
export interface TraceEvent {
  at: number;
  text: string;
}

const MAX_EVENTS = 80;
const STALL_TICK_MS = 50;
const STALL_REPORT_MS = 200;

const events: TraceEvent[] = [];
const listeners = new Set<() => void>();
let lastStall: { at: number; duration: number } | null = null;

export function trace(text: string) {
  events.push({ at: Date.now(), text });
  if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
  for (const listener of listeners) listener();
}

export function getTrace(): readonly TraceEvent[] {
  return events;
}

export function getLastStall() {
  return lastStall;
}

export function clearTrace() {
  events.length = 0;
  lastStall = null;
  for (const listener of listeners) listener();
}

export function subscribeTrace(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let monitorsStarted = false;

/** JS 线程每 50ms 打一次点，间隔明显变长说明 JS 被占住了。 */
export function startTraceMonitors(queryClient: QueryClient) {
  if (monitorsStarted) return;
  monitorsStarted = true;
  let last = Date.now();
  setInterval(() => {
    const now = Date.now();
    const stalled = now - last - STALL_TICK_MS;
    last = now;
    if (stalled >= STALL_REPORT_MS) {
      lastStall = { at: now, duration: stalled };
      trace(`JS 卡顿 ${stalled}ms`);
    }
  }, STALL_TICK_MS);
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success') {
      trace(`数据到达 ${String(event.query.queryKey[0])}`);
    }
  });
}

/** 列表里显示的时间：时:分:秒.毫秒。 */
export function formatTraceTime(at: number) {
  const date = new Date(at);
  const pad = (value: number, width = 2) => String(value).padStart(width, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}
