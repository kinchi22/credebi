'use client';

import { type ReactNode } from 'react';
import { type AccountTrendAnswer } from '../server/account-trend';
import { type Shown } from '../server/report-outcome';
import { type SectionRead } from '../server/section-read';
import { AccountTrendOutcome } from './account-trend-outcome';
import { KeptRead } from './kept-read';

export type KeptAccountTrendProps = {
  readonly read: SectionRead<Shown<AccountTrendAnswer>>;
  readonly name: string;
};

export function KeptAccountTrend({ read, name }: KeptAccountTrendProps): ReactNode {
  return (
    <KeptRead read={read} name={name}>
      {(answer) => <AccountTrendOutcome answer={answer} />}
    </KeptRead>
  );
}
