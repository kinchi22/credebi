import Link from 'next/link';
import { type Money } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { type ReactNode } from 'react';
import { formatAmount } from './amount';
import { BUDGET_GRID } from './budget-row-classes';
import { type FigureWidths } from './report-bar';
import { shareOfTotal } from '@repo/core/entries';
import { formatShare } from './share';
import { ACCOUNT_LINK } from './text-classes';

export const NO_AMOUNT = '\u2014';
const ROW = 'border-b border-border last:border-b-0';
const LABEL = 'pr-3 text-left wrap-anywhere';
const LABEL_PADDING = 'py-2';
const AMOUNT = `py-2 text-right whitespace-nowrap ${typeClasses.figure}`;
const GROUP_AMOUNT = `${AMOUNT} font-medium`;
const SHARE = `py-2 pl-2 text-right whitespace-nowrap text-text-muted ${typeClasses['figure-sm']}`;
const COLUMN_SHARE = 'w-px';
const BARRED_ROW = `${BUDGET_GRID} items-center`;
const BARRED_LABEL = 'col-start-1 row-start-1';
const BARRED_AMOUNT = 'col-start-2 row-start-1 wide:@[20rem]:col-start-3';
const BARRED_SHARE = 'col-start-3 row-start-1 wide:@[20rem]:col-start-4';
const BAR_CELL = 'col-span-full row-start-2 mb-2 h-2 wide:@[20rem]:col-start-2 wide:@[20rem]:col-end-3 wide:@[20rem]:row-start-1 wide:@[20rem]:mb-0 wide:@[20rem]:h-6 wide:@[20rem]:pr-3';
const TOTAL_ROW = 'border-t-2 border-border font-semibold';

export type AmountRowVariant = 'account' | 'group' | 'grouped' | 'total';

export const ROW_CLASSES: Readonly<Record<AmountRowVariant, { readonly row: string; readonly label: string }>> = {
  account: { row: ROW, label: `${LABEL} ${LABEL_PADDING} font-normal` },
  group: { row: ROW, label: `${LABEL} font-semibold` },
  grouped: { row: ROW, label: `${LABEL} ${LABEL_PADDING} pl-4 font-normal` },
  total: { row: TOTAL_ROW, label: `${LABEL} ${LABEL_PADDING} font-semibold` },
};

export type AmountRowProps = {
  readonly label: ReactNode;
  readonly amount: Money | undefined;
  readonly shareOf?: Money;
  readonly blankBeforeAmount?: boolean;
  readonly variant?: AmountRowVariant;
  readonly href?: string | undefined;
  readonly id?: string;
  readonly hidden?: boolean;
  readonly bar?: ReactNode;
  readonly figureWidths?: FigureWidths | undefined;
};

export function AmountRow({ label, amount, shareOf, blankBeforeAmount = false, variant = 'account', href, id, hidden, bar, figureWidths }: AmountRowProps): ReactNode {
  const classes = ROW_CLASSES[variant];
  const barred = bar !== undefined;
  return (
    <tr id={id} hidden={hidden} className={barred ? `${BARRED_ROW} ${classes.row}` : classes.row}>
      <th scope="row" className={barred ? `${BARRED_LABEL} ${classes.label}` : classes.label}>
        {href === undefined ? (
          label
        ) : (
          <Link href={href} className={ACCOUNT_LINK}>
            {label}
          </Link>
        )}
      </th>
      {blankBeforeAmount ? <td /> : null}
      {barred ? (
        <td aria-hidden="true" className={BAR_CELL}>
          {bar}
        </td>
      ) : null}
      <td
        className={`${barred ? BARRED_AMOUNT : ''} ${variant === 'group' ? GROUP_AMOUNT : AMOUNT}`}
        style={figureWidths && { minWidth: `${String(figureWidths.amount)}ch` }}
      >
        {amount === undefined ? NO_AMOUNT : formatAmount(amount)}
      </td>
      {shareOf === undefined || amount === undefined ? null : (
        <td
          className={`${barred ? BARRED_SHARE : COLUMN_SHARE} ${SHARE}`}
          style={figureWidths && { minWidth: `calc(${String(figureWidths.share)}ch + 0.5rem)` }}
        >
          {formatShare(shareOfTotal(amount, shareOf))}
        </td>
      )}
    </tr>
  );
}
