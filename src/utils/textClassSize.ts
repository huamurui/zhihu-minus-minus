import designTokens from '@/constants/designTokens.json';

const NAMED_SIZES: Record<string, number> = {
  ...designTokens.typography.fontSize,
  ...designTokens.typography.classFontSize,
};
const cache = new Map<string, number | undefined>();

/**
 * Font size written in a className, before the reader's scale. `Text` always
 * sets an inline size, which would otherwise hide the class. As in CSS built
 * from these classes, an unprefixed size is the base value; variants such as
 * `md:text-lg` are left to NativeWind and not read here.
 */
export function getTextClassSize(className?: string): number | undefined {
  if (!className) return undefined;
  if (cache.has(className)) return cache.get(className);
  let size: number | undefined;
  for (const name of className.split(/\s+/)) {
    if (!name.startsWith('text-')) continue;
    const value = name.slice(5);
    const custom = /^\[(\d+(?:\.\d+)?)px\]$/.exec(value);
    const next = custom ? Number(custom[1]) : NAMED_SIZES[value];
    if (next) size = next;
  }
  cache.set(className, size);
  return size;
}
