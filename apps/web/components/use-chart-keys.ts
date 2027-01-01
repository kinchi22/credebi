'use client';

import { createElement, useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { answerToKey, createTooltipSender } from './chart-keys';
import { ChartTooltipSender } from './chart-tooltip-sender';

export type ChartKeys = {
  readonly frame: RefObject<HTMLDivElement | null>;
  readonly onShow: (period: string) => void;
  readonly sync: { readonly syncId: string; readonly syncMethod: () => number };
  readonly sender: ReactNode;
};

export function useChartKeys(periods: readonly string[]): ChartKeys {
  const frame = useRef<HTMLDivElement>(null);
  const shown = useRef<string | undefined>(undefined);
  const keysDrive = useRef(false);
  const sending = useRef(false);
  const syncId = useId();
  const sentIndex = useRef(0);
  const syncMethod = useCallback(() => sentIndex.current, []);
  const [sender] = useState(createTooltipSender);

  useEffect(() => {
    const element = frame.current;
    const listening = new AbortController();
    const capture = { capture: true, signal: listening.signal };
    const ignoreRestingPointer = (event: Event): void => {
      if (keysDrive.current && event.isTrusted) {
        event.stopPropagation();
      }
    };
    const stopSending = (): void => {
      sending.current = false;
    };
    const followPointer = (): void => {
      keysDrive.current = false;
      stopSending();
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
      if (!event.isTrusted || !element || !wrapper || !chart || !(event.target instanceof Node) || !chart.contains(event.target)) {
        return;
      }
      const tooltipOpen = element.querySelector('[role="tooltip"]') !== null;
      const answer = answerToKey(periods, shown.current, event.key, tooltipOpen);
      if (event.target !== chart) {
        chart.focus({ preventScroll: true });
      }
      if (answer === undefined) {
        return;
      }
      keysDrive.current = true;
      if (answer === 'Enter' || !sending.current) {
        wrapper.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
      }
      if (answer === 'Enter') {
        wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: answer, bubbles: true }));
        return;
      }
      event.stopPropagation();
      const starting = !sending.current;
      if (starting) {
        wrapper.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        sending.current = true;
      }
      sentIndex.current = answer;
      sender.send(starting, element.clientHeight);
    };
    const closeSent = ({ isTrusted, relatedTarget }: FocusEvent): void => {
      if (isTrusted && !(relatedTarget instanceof Node && element?.contains(relatedTarget))) {
        stopSending();
        sender.close();
      }
    };
    element?.addEventListener('keydown', onKeyDown, capture);
    element?.addEventListener('focusin', stopSending, capture);
    element?.addEventListener('focusout', closeSent, capture);
    element?.addEventListener('mouseover', ignoreRestingPointer, capture);
    element?.addEventListener('mouseout', ignoreRestingPointer, capture);
    element?.addEventListener('pointerdown', pressWhereItRests, capture);
    element?.addEventListener('pointermove', followPointer, capture);
    return () => {
      listening.abort();
    };
  }, [periods, sender]);

  const onShow = useCallback((period: string): void => {
    shown.current = period;
  }, []);

  return { frame, onShow, sync: { syncId, syncMethod }, sender: createElement(ChartTooltipSender, { syncId, sender }) };
}
