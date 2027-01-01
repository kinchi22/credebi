'use client';

import { CHART_LOOK } from '@repo/ui/chart-look';
import { type ReactNode } from 'react';
import { LineChart, Tooltip } from 'recharts';

export type SentTooltip = {
  readonly press: number;
  readonly open: boolean;
  readonly height: number;
};

const SENDER_WIDTH = 100;

const NOTHING_SHOWN = (): null => null;

export function ChartTooltipSender({ syncId, sent }: { readonly syncId: string; readonly sent: SentTooltip }): ReactNode {
  const { press, open, height } = sent;
  if (press === 0) {
    return null;
  }
  return (
    <div hidden>
      <LineChart key={press} width={SENDER_WIDTH} height={height} data={[{}]} {...CHART_LOOK} syncId={syncId} accessibilityLayer={false}>
        <Tooltip {...(open ? { defaultIndex: 0 } : {})} content={NOTHING_SHOWN} cursor={false} isAnimationActive={false} />
      </LineChart>
    </div>
  );
}
