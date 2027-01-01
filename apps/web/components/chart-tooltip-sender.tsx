'use client';

import { CHART_LOOK } from '@repo/ui/chart-look';
import { useSyncExternalStore, type ReactNode } from 'react';
import { LineChart, Tooltip } from 'recharts';
import { type TooltipSender } from './chart-keys';

const SENDER_WIDTH = 100;

const TWO_PLACES = [{}, {}];

const NOTHING_SHOWN = (): null => null;

export function ChartTooltipSender({ syncId, sender }: { readonly syncId: string; readonly sender: TooltipSender }): ReactNode {
  const { session, turn, open, height } = useSyncExternalStore(sender.subscribe, sender.read, sender.read);
  if (session === 0) {
    return null;
  }
  return (
    <div hidden>
      <LineChart key={session} width={SENDER_WIDTH} height={height} data={TWO_PLACES} {...CHART_LOOK} syncId={syncId} accessibilityLayer={false}>
        <Tooltip {...(open ? { defaultIndex: turn % 2 } : {})} content={NOTHING_SHOWN} cursor={false} isAnimationActive={false} />
      </LineChart>
    </div>
  );
}
