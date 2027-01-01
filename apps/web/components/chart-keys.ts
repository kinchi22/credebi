export type ArrowKey = 'ArrowLeft' | 'ArrowRight';

const isArrowKey = (key: string): key is ArrowKey => key === 'ArrowLeft' || key === 'ArrowRight';

const times = (count: number, key: ArrowKey): readonly ArrowKey[] => Array.from({ length: count }, () => key);

export const keysToReplay = (
  periods: readonly string[],
  shown: string | undefined,
  key: string,
): readonly ArrowKey[] => {
  const index = periods.findIndex((period) => period === shown);
  if (!isArrowKey(key) || index < 0 || periods.length < 2) return [];
  return [...times(periods.length, 'ArrowLeft'), 'ArrowRight', 'ArrowLeft', ...times(index, 'ArrowRight')];
};
