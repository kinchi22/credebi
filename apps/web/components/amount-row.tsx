import Link from 'next/link';
import { type Money } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { type ReactNode } from 'react';
import { formatAmount } from './amount';
import { shareOfTotal } from '@repo/core/entries';
import { formatShare } from './share';
import { ACCOUNT_LINK } from './text-classes';

export const NO_AMOUNT = '\u2014';
const ROW = 'border-b border-border last:border-b-0';
const LABEL = 'pr-3 text-left wrap-anywhere';
const LABEL_PADDING = 'py-2';
const AMOUNT = `py-2 text-right whitespace-nowrap ${typeClasses.figure}`;
const GROUP_AMOUNT = `${AMOUNT} font-medium`;
export const PREVIOUS_AMOUNT = `py-2 pr-3 text-right whitespace-nowrap text-text-muted ${typeClasses['figure-sm']}`;
const SHARE = `w-px py-2 pl-2 text-right whitespace-nowrap text-text-muted ${typeClasses['figure-sm']}`;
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
  readonly previous?: Money | undefined;
  readonly variant?: AmountRowVariant;
  readonly href?: string | undefined;
  readonly id?: string;
  readonly hidden?: boolean;
};

export function AmountRow({ label, amount, shareOf, previous, variant = 'account', href, id, hidden }: AmountRowProps): ReactNode {
  const classes = ROW_CLASSES[variant];
  return (
    <tr id={id} hidden={hidden} className={classes.row}>
      <th scope="row" className={classes.label}>
        {href === undefined ? (
          label
        ) : (
          <Link href={href} className={ACCOUNT_LINK}>
            {label}
          </Link>
        )}
      </th>
      {previous === undefined ? null : (
        <td className={variant === 'group' || variant === 'total' ? `${PREVIOUS_AMOUNT} font-medium` : PREVIOUS_AMOUNT}>
          {formatAmount(previous)}
        </td>
      )}
      <td className={variant === 'group' ? GROUP_AMOUNT : AMOUNT}>{amount === undefined ? NO_AMOUNT : formatAmount(amount)}</td>
      {shareOf === undefined || amount === undefined ? null : <td className={SHARE}>{formatShare(shareOfTotal(amount, shareOf))}</td>}
    </tr>
  );
}
