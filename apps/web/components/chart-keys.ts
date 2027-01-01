export type ArrowKey = 'ArrowLeft' | 'ArrowRight';

export type ReplayedKey = ArrowKey | 'Enter';

const isArrowKey = (key: string): key is ArrowKey => key === 'ArrowLeft' || key === 'ArrowRight';

const times = (count: number, key: ArrowKey): readonly ArrowKey[] => Array.from({ length: count }, () => key);

export const keysToReplay = (
  periods: readonly string[],
  shown: string | undefined,
  key: string,
  tooltipOpen: boolean,
): readonly ReplayedKey[] => {
  const index = periods.findIndex((period) => period === shown);
  if (!isArrowKey(key) || index < 0) return [];
  if (periods.length === 1) return tooltipOpen ? [] : ['Enter'];
  return [...times(periods.length, 'ArrowLeft'), 'ArrowRight', 'ArrowLeft', ...times(index, 'ArrowRight')];
};
