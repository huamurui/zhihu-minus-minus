import { trace } from './tapTrace';

/**
 * 临时诊断：量一次重渲染里各子树花了多少 JS 时间。
 * React 深度优先渲染，同一父节点下「开始标记 → 子树 → 结束标记」依次执行，
 * 两个标记的时间差就是中间子树的 render 耗时（不含提交到原生）。
 */
interface Pass {
  label: string;
  start: number;
  starts: Map<string, number>;
  totals: Map<string, { count: number; ms: number }>;
}

let pass: Pass | null = null;

export function beginRenderPass(label: string) {
  pass = {
    label,
    start: performance.now(),
    starts: new Map(),
    totals: new Map(),
  };
}

export function RenderMark(props: {
  group: string;
  instance: string;
  edge: 'start' | 'end';
}) {
  markRender(props.group, props.instance, props.edge);
  return null;
}

/** 组件函数体开头可直接调用，把 hooks 的耗时也算进去。 */
export function markRender(
  group: string,
  instance: string,
  edge: 'start' | 'end',
) {
  const current = pass;
  if (current) {
    const key = `${group}:${instance}`;
    const now = performance.now();
    if (edge === 'start') {
      current.starts.set(key, now);
    } else {
      const startedAt = current.starts.get(key);
      if (startedAt !== undefined) {
        const total = current.totals.get(group) ?? { count: 0, ms: 0 };
        total.count += 1;
        total.ms += now - startedAt;
        current.totals.set(group, total);
      }
    }
  }
}

/** 在发起重渲染的组件的 useLayoutEffect 里调用：此时子树已渲染并提交。 */
export function endRenderPass(extra: string, minMs = 16) {
  const current = pass;
  pass = null;
  if (!current) return;
  const total = performance.now() - current.start;
  if (total < minMs) return;
  const parts = [...current.totals.entries()].map(
    ([group, value]) => `${group} ${value.count} 个 ${value.ms.toFixed(0)}ms`,
  );
  trace(
    `${current.label} 渲染+提交 ${total.toFixed(0)}ms：${parts.join('，') || '无标记'}；${extra}`,
  );
}
