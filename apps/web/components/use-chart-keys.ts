'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { keysToReplay } from './chart-keys';

export type ChartKeys = {
  readonly frame: RefObject<HTMLDivElement | null>;
  readonly onShow: (period: string) => void;
};

export function useChartKeys(periods: readonly string[]): ChartKeys {
  const frame = useRef<HTMLDivElement>(null);
  const shown = useRef<string | undefined>(undefined);
  const keysDrive = useRef(false);

  useEffect(() => {
    const element = frame.current;
    const listening = new AbortController();
    const capture = { capture: true, signal: listening.signal };
    const ignoreRestingPointer = (event: Event): void => {
      if (keysDrive.current && event.isTrusted) {
        event.stopPropagation();
      }
    };
    const followPointer = (): void => {
      keysDrive.current = false;
    };
    const pressWhereItRests = ({ isTrusted, target, clientX, clientY }: PointerEvent): void => {
      if (!keysDrive.current || !isTrusted) {
        return;
      }
      followPointer();
      target?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX, clientY }));
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      const wrapper = element?.querySelector('.recharts-wrapper');
      const chart = wrapper?.querySelector<SVGSVGElement>('svg.recharts-surface');
      if (!event.isTrusted || !wrapper || !chart || !(event.target instanceof Node) || !chart.contains(event.target)) {
        return;
      }
      const tooltipOpen = element?.querySelector('[role="tooltip"]') !== null;
      const keys = keysToReplay(periods, shown.current, event.key, tooltipOpen);
      if (event.target !== chart) {
        chart.focus({ preventScroll: true });
      }
      if (keys.length === 0) {
        return;
      }
      keysDrive.current = true;
      wrapper.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
      for (const key of keys) {
        wrapper.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      }
    };
    element?.addEventListener('keydown', onKeyDown, capture);
    element?.addEventListener('mouseover', ignoreRestingPointer, capture);
    element?.addEventListener('mouseout', ignoreRestingPointer, capture);
    element?.addEventListener('pointerdown', pressWhereItRests, capture);
    element?.addEventListener('pointermove', followPointer, capture);
    return () => {
      listening.abort();
    };
  }, [periods]);

  const onShow = useCallback((period: string): void => {
    shown.current = period;
  }, []);

  return { frame, onShow };
}
