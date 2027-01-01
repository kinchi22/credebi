export type ArrowKey = 'ArrowLeft' | 'ArrowRight';

export const isArrowKey = (key: string): key is ArrowKey => key === 'ArrowLeft' || key === 'ArrowRight';

const times = (count: number, key: ArrowKey): readonly ArrowKey[] => Array.from({ length: count }, () => key);

export const keysToPeriod = (index: number, count: number): readonly ArrowKey[] =>
  count < 2 ? [] : [...times(count, 'ArrowLeft'), 'ArrowRight', 'ArrowLeft', ...times(index, 'ArrowRight')];
