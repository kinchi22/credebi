import { type EntryFormMode, type Side } from '@repo/contracts';
import { type ReactNode } from 'react';
import { SIDE_TONE } from './side-classes';

type Bar = { readonly side: Side; readonly width: number };

const BAR_HEIGHT = 4;
const BAR_PITCH = 9;
const DRAWING_WIDTH = 72;

const MODE_BARS: Readonly<Record<EntryFormMode, readonly Bar[]>> = {
  'two-line': [
    { side: 'debit', width: 56 },
    { side: 'credit', width: 56 },
  ],
  'multi-line': [
    { side: 'debit', width: 64 },
    { side: 'debit', width: 40 },
    { side: 'credit', width: 52 },
    { side: 'credit', width: 28 },
  ],
};

export function ModeDrawing({ mode }: { readonly mode: EntryFormMode }): ReactNode {
  const bars = MODE_BARS[mode];
  const height = (bars.length - 1) * BAR_PITCH + BAR_HEIGHT;
  return (
    <svg aria-hidden="true" width={DRAWING_WIDTH} height={height} className="self-start">
      {bars.map((bar, index) => (
        <rect
          key={index}
          x={0}
          y={index * BAR_PITCH}
          width={bar.width}
          height={BAR_HEIGHT}
          rx={BAR_HEIGHT / 2}
          className={SIDE_TONE[bar.side].fill}
        />
      ))}
    </svg>
  );
}
