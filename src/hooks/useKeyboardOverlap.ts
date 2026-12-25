import { useCallback, useEffect, useRef } from 'react';
import {
  Keyboard,
  type KeyboardEvent,
  Platform,
  type ViewInstance,
} from 'react-native';

export interface KeyboardOverlap {
  /** How much of the container the keyboard covers, from its lower edge up. */
  overlap: number;
  /** How long the system takes to move the keyboard there; 0 when it is there. */
  duration: number;
  /** Upper edge of the keyboard, in the coordinates of a touch's `pageY`. */
  keyboardTop?: number;
}

interface KeyboardOverlapHandlers {
  onOverlapChange: (change: KeyboardOverlap) => void;
  /** Reported before the covered part has been measured. */
  onVisibleChange?: (visible: boolean) => void;
}

/** Measure what the keyboard covers of a container, wherever that sits on the page. */
export function useKeyboardOverlap(handlers: KeyboardOverlapHandlers) {
  const containerRef = useRef<ViewInstance>(null);
  const keyboardFrame = useRef(Keyboard.metrics());
  const measurementSequence = useRef(0);
  const mounted = useRef(false);
  const latest = useRef(handlers);
  latest.current = handlers;

  const measureOverlap = useCallback((duration = 0) => {
    const frame = keyboardFrame.current;
    const container = containerRef.current;
    const sequence = ++measurementSequence.current;
    if (!frame || !container) return;

    const applyMeasurement = (y: number, height: number) => {
      if (
        !mounted.current ||
        sequence !== measurementSequence.current ||
        containerRef.current !== container ||
        !Number.isFinite(y) ||
        !Number.isFinite(height) ||
        height <= 0
      )
        return;
      latest.current.onOverlapChange({
        overlap: Math.max(0, y + height - frame.screenY),
        duration,
        keyboardTop: frame.screenY,
      });
    };

    if (Platform.OS === 'android') {
      // Expo's Android root is edge-to-edge. measure's pageY is relative to
      // that root; measureInWindow would subtract the visible status bar.
      container.measure((_x, _y, _width, height, _pageX, pageY) =>
        applyMeasurement(pageY, height),
      );
    } else {
      // iOS keyboard frames are converted to window coordinates by RN.
      container.measureInWindow((_x, y, _width, height) =>
        applyMeasurement(y, height),
      );
    }
  }, []);

  const onContainerLayout = useCallback(
    () => measureOverlap(),
    [measureOverlap],
  );

  useEffect(() => {
    mounted.current = true;
    keyboardFrame.current = Keyboard.metrics();
    latest.current.onVisibleChange?.(keyboardFrame.current !== undefined);
    measureOverlap();

    const show = (event: KeyboardEvent) => {
      keyboardFrame.current = event.endCoordinates;
      latest.current.onVisibleChange?.(true);
      // Android's DidShow arrives after the IME has opened. Animating the
      // correction leaves the input under the IME meanwhile.
      measureOverlap(Platform.OS === 'ios' ? event.duration || 250 : 0);
    };
    const hide = (event: KeyboardEvent) => {
      keyboardFrame.current = undefined;
      measurementSequence.current += 1;
      latest.current.onVisibleChange?.(false);
      latest.current.onOverlapChange({
        overlap: 0,
        duration: Platform.OS === 'ios' ? event.duration || 250 : 0,
      });
    };
    const subscriptions = [
      Keyboard.addListener(
        Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
        show,
      ),
      Keyboard.addListener(
        Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
        hide,
      ),
    ];
    if (Platform.OS === 'ios') {
      subscriptions.push(
        Keyboard.addListener('keyboardWillChangeFrame', (event) => {
          if (keyboardFrame.current) show(event);
        }),
      );
    }
    return () => {
      mounted.current = false;
      measurementSequence.current += 1;
      for (const subscription of subscriptions) subscription.remove();
    };
  }, [measureOverlap]);

  return { containerRef, onContainerLayout };
}
