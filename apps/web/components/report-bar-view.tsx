import { type Money } from '@repo/contracts';
import { type CSSProperties, type ReactNode } from 'react';
import { barLength, isBroken } from './report-bar';
import { REPORT_BAR_FILL, type ReportBarKind } from './report-bar-classes';

export type ReportBarProps = {
  readonly variant: ReportBarKind;
  readonly amount: Money;
  readonly scale: number;
  readonly hasBreak?: boolean | undefined;
};

const SCALE_BREAK_SPACE = '24px';

const WAVE = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' preserveAspectRatio='none'><path d='M0 0H8C11 4 11 8 8 12S5 20 8 24H0ZM15 0H24V24H15C12 20 12 16 15 12S18 4 15 0Z'/></svg>`;

const SCALE_BREAK: CSSProperties = {
  width: '100%',
  maskImage: `linear-gradient(black, black), url("data:image/svg+xml,${encodeURIComponent(WAVE)}")`,
  maskSize: `calc(100% - ${SCALE_BREAK_SPACE} + 1px) 100%, ${SCALE_BREAK_SPACE} 100%`,
  maskPosition: 'left, right',
  maskRepeat: 'no-repeat',
};

function styleOf(length: number, broken: boolean, hasBreak: boolean): CSSProperties {
  if (broken) return SCALE_BREAK;
  return { width: hasBreak ? `calc((100% - ${SCALE_BREAK_SPACE}) * ${String(length)})` : `${String(length * 100)}%` };
}

export function ReportBar({ variant, amount, scale, hasBreak = false }: ReportBarProps): ReactNode {
  const length = barLength(amount, scale);
  return length === undefined ? null : (
    <div data-testid="report-bar" className={`h-full ${REPORT_BAR_FILL[variant]}`} style={styleOf(length, isBroken(amount, scale), hasBreak)} />
  );
}
