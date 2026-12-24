'use client';

import Link from 'next/link';
import { type AccountGroupId, type AccountId, type Money } from '@repo/contracts';
import { differenceOf, percentageOf, type BudgetFigures } from '@repo/core/budget';
import { typeClasses } from '@repo/ui/type-classes';
import { useId, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { barOf, drawsBar, scaleOf, type BarKind } from './budget-bar';
import { BUDGET_NAME, BUDGET_ROW, OVER_TEXT } from './budget-bar-classes';
import { OnBar, PhoneBar, WideBar } from './budget-bar-view';
import { NO_AMOUNT } from './amount-row';
import { GroupToggle, useGroupExpansion, type KeepCollapsed } from './statement-group';
import { ACCOUNT_LINK } from './text-classes';

const FIGURE = `whitespace-nowrap ${typeClasses['figure-sm']}`;
const ON_BAR_ROW = 'col-start-1 col-end-[-1] row-start-2 h-6 mb-2 wide:row-start-1 wide:row-end-3 wide:mb-0';
const BUDGET_CELL = `${FIGURE} ${ON_BAR_ROW} relative z-10 text-right wide:static wide:col-start-2 wide:col-end-3 wide:h-auto`;
const ACTUAL_CELL = `${FIGURE} ${ON_BAR_ROW} wide:col-start-3 wide:col-end-4`;
const DIFFERENCE_CELL = `${FIGURE} col-start-2 row-start-1 text-right leading-4 wide:col-start-4 wide:self-end`;
const PERCENTAGE_CELL = `${FIGURE} col-start-3 row-start-1 text-right leading-4 wide:col-start-4 wide:row-start-2 wide:self-start`;

const percentageText = (figures: BudgetFigures): string => {
  const percentage = percentageOf(figures);
  return percentage === null ? NO_AMOUNT : `${String(percentage)}%`;
};

const amountText = (amount: { readonly ok: true; readonly value: Money } | { readonly ok: false }): string =>
  amount.ok ? formatAmount(amount.value) : NO_AMOUNT;

export type FigureCellsProps = {
  readonly kind: BarKind;
  readonly figures: BudgetFigures;
  readonly scale: number;
};

export function FigureCells({ kind, figures, scale }: FigureCellsProps): ReactNode {
  const drawn = drawsBar(kind, figures);
  const wide = drawn ? barOf(figures, scale) : undefined;
  const phone = drawn ? barOf(figures, scaleOf([figures])) : undefined;
  const over = figures.actual > figures.budget ? OVER_TEXT[kind] : undefined;
  const budget = formatAmount(figures.budget);
  const actual = formatAmount(figures.actual);
  return (
    <>
      <td className={BUDGET_CELL}>
        <span className="max-wide:absolute max-wide:top-0 max-wide:right-2 max-wide:leading-6">{budget}</span>
        {phone === undefined ? null : (
          <OnBar end={phone.end}>
            <span className="absolute top-0 right-2">{budget}</span>
          </OnBar>
        )}
      </td>
      <td className={ACTUAL_CELL}>
        <WideBar kind={kind} bar={wide} text={actual} />
        <PhoneBar kind={kind} bar={phone} text={actual} />
      </td>
      <td className={`${DIFFERENCE_CELL} ${over ?? 'text-text-muted'}`}>{amountText(differenceOf(figures))}</td>
      <td className={`${PERCENTAGE_CELL} ${over ?? ''}`}>{percentageText(figures)}</td>
    </>
  );
}

export type BudgetAccountFigures = BudgetFigures & {
  readonly account: AccountId;
  readonly name: string;
  readonly href: string;
};

type AccountRowProps = BudgetAccountFigures & {
  readonly kind: BarKind;
  readonly scale: number;
  readonly id?: string;
  readonly hidden?: boolean;
  readonly grouped?: boolean;
};

export function BudgetAccountRow({ kind, scale, name, href, id, hidden, grouped = false, ...figures }: AccountRowProps): ReactNode {
  return (
    <tr id={id} hidden={hidden} className={BUDGET_ROW}>
      <th scope="row" className={`${BUDGET_NAME} py-2 font-normal ${grouped ? 'pl-4' : ''}`}>
        <Link href={href} className={ACCOUNT_LINK}>
          {name}
        </Link>
      </th>
      <FigureCells kind={kind} figures={figures} scale={scale} />
    </tr>
  );
}

export type BudgetGroupRowsProps = BudgetFigures & {
  readonly kind: BarKind;
  readonly scale: number;
  readonly group: AccountGroupId;
  readonly name: string;
  readonly collapsed: boolean;
  readonly accounts: readonly BudgetAccountFigures[];
  readonly keep: KeepCollapsed;
};

export function BudgetGroupRows({ kind, scale, group, name, collapsed, accounts, keep, ...figures }: BudgetGroupRowsProps): ReactNode {
  const id = useId();
  const { expanded, toggle } = useGroupExpansion(group, collapsed, keep);
  const rows = accounts.map((account) => ({ ...account, id: `${id}${account.account}` }));

  return (
    <>
      <tr className={BUDGET_ROW}>
        <th scope="row" className={`${BUDGET_NAME} font-semibold`}>
          <GroupToggle name={name} expanded={expanded} controls={rows.map((row) => row.id).join(' ')} onToggle={toggle} />
        </th>
        <FigureCells kind={kind} figures={figures} scale={scale} />
      </tr>
      {rows.map(({ id: rowId, ...row }) => (
        <BudgetAccountRow key={row.account} {...row} kind={kind} scale={scale} id={rowId} hidden={!expanded} grouped />
      ))}
    </>
  );
}
