import { type Money } from '@repo/contracts';
import { type CSSProperties, type ReactNode } from 'react';
import { barLength } from './report-bar';
import { REPORT_BAR_FILL, type ReportBarKind } from './report-bar-classes';

export type ReportBarProps = {
  readonly variant: ReportBarKind;
  readonly amount: Money;
  readonly scale: number;
  readonly hasBreak?: boolean | undefined;
};

const RESERVED = '24px';

const WAVE = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' preserveAspectRatio='none'><path d='M0 0H8C11 4 11 8 8 12S5 20 8 24H0ZM15 0H24V24H15C12 20 12 16 15 12S18 4 15 0Z'/></svg>`;

const SCALE_BREAK: CSSProperties = {
  width: '100%',
  maskImage: `linear-gradient(black, black), url("data:image/svg+xml,${encodeURIComponent(WAVE)}")`,
  maskSize: `calc(100% - ${RESERVED} + 1px) 100%, ${RESERVED} 100%`,
  maskPosition: 'left, right',
  maskRepeat: 'no-repeat',
};

function styleOf(length: number, hasBreak: boolean): CSSProperties {
  if (!hasBreak) return { width: `${String(length * 100)}%` };
  return length > 1 ? SCALE_BREAK : { width: `calc((100% - ${RESERVED}) * ${String(length)})` };
}

export function ReportBar({ variant, amount, scale, hasBreak = false }: ReportBarProps): ReactNode {
  const length = barLength(amount, scale);
  return length === undefined ? null : (
    <div data-testid="report-bar" className={`h-full ${REPORT_BAR_FILL[variant]}`} style={styleOf(length, hasBreak)} />
  );
}
