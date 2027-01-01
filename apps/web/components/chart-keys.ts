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
