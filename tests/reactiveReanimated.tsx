import type { ScrollEvent } from 'react-native-reanimated';

type Listener = () => void;
const listeners = new Set<Listener>();
export const mockStripScrollTo = jest.fn<void, [number]>();

/** 只够测标签栏的假 Reanimated：共享值一变，反应立刻同步执行。 */
export function createReactiveReanimated() {
  const react = jest.requireActual<typeof import('react')>('react');
  const { ScrollView, Text, View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { ScrollView, Text, View },
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useAnimatedRef: () => react.useRef(null),
    useSharedValue: <T,>(initial: T) =>
      react.useState(() => {
        let current = initial;
        return {
          get value() {
            return current;
          },
          set value(next: T) {
            current = next;
            for (const listener of [...listeners]) listener();
          },
        };
      })[0],
    useAnimatedReaction: <T,>(
      prepare: () => T,
      reaction: (now: T, before: T | null) => void,
    ) => {
      const latest = react.useRef({ prepare, reaction });
      latest.current = { prepare, reaction };
      react.useEffect(() => {
        let before: T | null = null;
        const run = () => {
          const now = latest.current.prepare();
          if (before !== null && now === before) return;
          const previous = before;
          before = now;
          latest.current.reaction(now, previous);
        };
        run();
        listeners.add(run);
        return () => void listeners.delete(run);
      }, []);
    },
    useAnimatedScrollHandler:
      (onScroll: (event: ScrollEvent) => void) =>
      (event: { nativeEvent: ScrollEvent }) =>
        onScroll(event.nativeEvent),
    scrollTo: (_ref: unknown, x: number) => mockStripScrollTo(x),
  };
}
