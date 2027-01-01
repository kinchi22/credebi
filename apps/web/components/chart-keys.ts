export type ArrowKey = 'ArrowLeft' | 'ArrowRight';

export type KeyAnswer = number | 'Enter';

const STEPS: Readonly<Record<ArrowKey, number>> = { ArrowLeft: -1, ArrowRight: 1 };

const isArrowKey = (key: string): key is ArrowKey => key === 'ArrowLeft' || key === 'ArrowRight';

export const answerToKey = (
  periods: readonly string[],
  shown: string | undefined,
  key: string,
  tooltipOpen: boolean,
): KeyAnswer | undefined => {
  const index = periods.findIndex((period) => period === shown);
  if (!isArrowKey(key) || index < 0) return undefined;
  if (periods.length === 1) return tooltipOpen ? undefined : 'Enter';
  return Math.min(Math.max(index + STEPS[key], 0), periods.length - 1);
};

export type SentTooltip = {
  readonly session: number;
  readonly turn: number;
  readonly open: boolean;
  readonly height: number;
};

export type KeyTooltip = {
  readonly read: () => SentTooltip;
  readonly subscribe: (listener: () => void) => () => void;
  readonly keysDrive: () => boolean;
  readonly takeOver: () => void;
  readonly show: (height: number) => void;
  readonly close: () => void;
  readonly yieldToPointer: () => void;
};

export const createKeyTooltip = (): KeyTooltip => {
  let sent: SentTooltip = { session: 0, turn: 0, open: false, height: 0 };
  let driving = false;
  const listeners = new Set<() => void>();
  const change = (next: SentTooltip): void => {
    sent = next;
    listeners.forEach((listener) => {
      listener();
    });
  };
  const close = (): void => {
    if (sent.open) change({ ...sent, open: false });
  };
  return {
    read: () => sent,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    keysDrive: () => driving,
    takeOver: () => {
      driving = true;
    },
    show: (height) => {
      change({ session: sent.session + (sent.open ? 0 : 1), turn: sent.turn + 1, open: true, height });
    },
    close,
    yieldToPointer: () => {
      driving = false;
      close();
    },
  };
};
