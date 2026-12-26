import { type Money } from '@repo/contracts';
import { type ReactNode } from 'react';
import { barLength } from './report-bar';
import { REPORT_BAR_FILL, type ReportBarKind } from './report-bar-classes';

export type ReportBarProps = {
  readonly variant: ReportBarKind;
  readonly amount: Money;
  readonly scale: number;
};

export function ReportBar({ variant, amount, scale }: ReportBarProps): ReactNode {
  const length = barLength(amount, scale);
  return length === undefined ? null : (
    <div data-testid="report-bar" className={`h-full ${REPORT_BAR_FILL[variant]}`} style={{ width: `${String(length * 100)}%` }} />
  );
}
