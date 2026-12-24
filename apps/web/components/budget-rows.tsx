'use client';

import Link from 'next/link';
import { type AccountGroupId, type AccountId, type Money } from '@repo/contracts';
import { differenceOf, percentageOf, type BudgetFigures } from '@repo/core/budget';
import { typeClasses } from '@repo/ui/type-classes';
import { useId, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { NO_AMOUNT } from './amount-row';
import { GroupToggle, useGroupExpansion, type KeepCollapsed } from './statement-group';
import { ACCOUNT_LINK } from './text-classes';

export const BUDGET_ROW = 'border-b border-border last:border-b-0 max-wide:grid max-wide:grid-cols-4';
export const BUDGET_NAME = 'py-2 pr-2 text-left wrap-anywhere max-wide:col-span-4 max-wide:pb-0';
export const BUDGET_FIGURE = `py-2 pl-2 text-right align-middle whitespace-nowrap ${typeClasses['figure-sm']}`;


const percentageText = (figures: BudgetFigures): string => {
  const percentage = percentageOf(figures);
  return percentage === null ? NO_AMOUNT : `${String(percentage)}%`;
};

const amountText = (amount: { readonly ok: true; readonly value: Money } | { readonly ok: false }): string =>
  amount.ok ? formatAmount(amount.value) : NO_AMOUNT;

export function FigureCells({ figures }: { readonly figures: BudgetFigures }): ReactNode {
  return (
    <>
      <td className={BUDGET_FIGURE}>{formatAmount(figures.budget)}</td>
      <td className={BUDGET_FIGURE}>{formatAmount(figures.actual)}</td>
      <td className={BUDGET_FIGURE}>{amountText(differenceOf(figures))}</td>
      <td className={BUDGET_FIGURE}>{percentageText(figures)}</td>
    </>
  );
}

export type BudgetAccountFigures = BudgetFigures & {
  readonly account: AccountId;
  readonly name: string;
  readonly href: string;
};

type AccountRowProps = BudgetAccountFigures & {
  readonly id?: string;
  readonly hidden?: boolean;
  readonly grouped?: boolean;
};

export function BudgetAccountRow({ name, href, id, hidden, grouped = false, ...figures }: AccountRowProps): ReactNode {
  return (
    <tr id={id} hidden={hidden} className={BUDGET_ROW}>
      <th scope="row" className={`${BUDGET_NAME} font-normal ${grouped ? 'pl-4' : ''}`}>
        <Link href={href} className={ACCOUNT_LINK}>
          {name}
        </Link>
      </th>
      <FigureCells figures={figures} />
    </tr>
  );
}

export type BudgetGroupRowsProps = BudgetFigures & {
  readonly group: AccountGroupId;
  readonly name: string;
  readonly collapsed: boolean;
  readonly accounts: readonly BudgetAccountFigures[];
  readonly keep: KeepCollapsed;
};

export function BudgetGroupRows({ group, name, collapsed, accounts, keep, ...figures }: BudgetGroupRowsProps): ReactNode {
  const id = useId();
  const { expanded, toggle } = useGroupExpansion(group, collapsed, keep);
  const rows = accounts.map((account) => ({ ...account, id: `${id}${account.account}` }));

  return (
    <>
      <tr className={BUDGET_ROW}>
        <th scope="row" className={`${BUDGET_NAME} py-0 font-semibold`}>
          <GroupToggle name={name} expanded={expanded} controls={rows.map((row) => row.id).join(' ')} onToggle={toggle} />
        </th>
        <FigureCells figures={figures} />
      </tr>
      {rows.map(({ id: rowId, ...row }) => (
        <BudgetAccountRow key={row.account} {...row} id={rowId} hidden={!expanded} grouped />
      ))}
    </>
  );
}
