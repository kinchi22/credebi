'use client';

import Link from 'next/link';
import { type AccountGroupId, type AccountId, type Money } from '@repo/contracts';
import { differenceOf, percentageOf, type BudgetFigures } from '@repo/core/budget';
import { typeClasses } from '@repo/ui/type-classes';
import { useId, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { barOf, drawsBar, scaleOf, type BarScale } from './budget-bar';
import { BAR_FILL, BAR_THICKNESS, PAST_TEXT, type BarThickness } from './budget-bar-classes';
import { OnBar, PhoneBar, WideBar } from './budget-bar-view';
import { BUDGET_NAME, BUDGET_ROW } from './budget-row-classes';
import { FixedMark } from './fixed-mark';
import { NO_AMOUNT } from './amount-row';
import { GroupToggle, useGroupExpansion, type KeepCollapsed } from './statement-group';
import { ACCOUNT_LINK } from './text-classes';

const FIGURE = `whitespace-nowrap ${typeClasses['figure-sm']}`;
const ON_BAR_ROW = 'col-start-1 col-end-[-1] row-start-2 mb-2 wide:row-start-1 wide:row-end-3 wide:mb-0';
const BUDGET_CELL = `${FIGURE} ${ON_BAR_ROW} order-1 relative text-right wide:order-none wide:static wide:col-start-2 wide:col-end-3 wide:h-auto`;
const ACTUAL_CELL = `${FIGURE} ${ON_BAR_ROW} wide:col-start-3 wide:col-end-4`;
const DIFFERENCE_CELL = `${FIGURE} col-start-2 row-start-1 text-right leading-4 wide:col-start-4 wide:self-end`;
const PERCENTAGE_CELL = `whitespace-nowrap ${typeClasses.figure} col-start-3 row-start-1 text-right leading-4 wide:col-start-4 wide:row-start-2 wide:self-start`;

const percentageText = (figures: BudgetFigures): string => {
  const percentage = percentageOf(figures);
  return percentage === null ? NO_AMOUNT : `${String(percentage)}%`;
};

const amountText = (amount: { readonly ok: true; readonly value: Money } | { readonly ok: false }): string =>
  amount.ok ? formatAmount(amount.value) : NO_AMOUNT;

const PAST_WEIGHT = 'font-semibold';
const PAST_PERCENTAGE = `-mx-1 rounded-control px-1 text-surface ${PAST_WEIGHT}`;

export type FigureCellsProps = {
  readonly figures: BudgetFigures;
  readonly bars: BarScale;
  readonly subtotal?: boolean;
  readonly account?: boolean;
};

export function FigureCells({ figures, bars: { kind, scale }, subtotal = false, account = false }: FigureCellsProps): ReactNode {
  const drawn = drawsBar(kind, figures);
  const wide = drawn ? barOf(figures, scale) : undefined;
  const phone = drawn ? barOf(figures, scaleOf([figures])) : undefined;
  const past = figures.actual > figures.budget;
  const weight = subtotal ? 'font-medium' : '';
  const budget = formatAmount(figures.budget);
  const actual = formatAmount(figures.actual);
  const thickness: BarThickness = account ? 'account' : 'sum';
  const { height, phoneLine } = BAR_THICKNESS[thickness];
  return (
    <>
      <td className={`${BUDGET_CELL} ${height} ${weight}`}>
        <span className={`max-wide:absolute max-wide:top-0 max-wide:right-2 ${phoneLine}`}>{budget}</span>
        {phone === undefined ? null : (
          <span className="wide:hidden">
            <OnBar end={phone.end} thickness={thickness}>
              <span className="absolute top-0 right-2">{budget}</span>
            </OnBar>
          </span>
        )}
      </td>
      <td className={`${ACTUAL_CELL} ${height} ${weight}`}>
        <WideBar kind={kind} bar={wide} text={actual} thickness={thickness} />
        <PhoneBar kind={kind} bar={phone} text={actual} thickness={thickness} />
      </td>
      <td className={`${DIFFERENCE_CELL} ${past ? `${PAST_TEXT[kind]} ${PAST_WEIGHT}` : `text-text-muted ${weight}`}`}>
        {amountText(differenceOf(figures))}
      </td>
      <td className={`${PERCENTAGE_CELL} ${weight}`}>
        {past ? <span className={`${PAST_PERCENTAGE} ${BAR_FILL[kind].within}`}>{percentageText(figures)}</span> : percentageText(figures)}
      </td>
    </>
  );
}

export type BudgetAccountFigures = BudgetFigures & {
  readonly account: AccountId;
  readonly name: string;
  readonly href: string;
  readonly fixed: boolean;
};

type AccountRowProps = BudgetAccountFigures & {
  readonly bars: BarScale;
  readonly id?: string;
  readonly hidden?: boolean;
  readonly grouped?: boolean;
};

export function BudgetAccountRow({ bars, name, href, fixed, id, hidden, grouped = false, ...figures }: AccountRowProps): ReactNode {
  return (
    <tr id={id} hidden={hidden} className={BUDGET_ROW}>
      <th scope="row" className={`${BUDGET_NAME} py-2 font-normal ${grouped ? 'pl-4' : ''}`}>
        <Link href={href} className={ACCOUNT_LINK}>
          {name}
        </Link>
        {fixed ? <FixedMark /> : null}
      </th>
      <FigureCells figures={figures} bars={bars} account />
    </tr>
  );
}

export type BudgetGroupRowsProps = BudgetFigures & {
  readonly bars: BarScale;
  readonly group: AccountGroupId;
  readonly name: string;
  readonly collapsed: boolean;
  readonly accounts: readonly BudgetAccountFigures[];
  readonly keep: KeepCollapsed;
};

export function BudgetGroupRows({ bars, group, name, collapsed, accounts, keep, ...figures }: BudgetGroupRowsProps): ReactNode {
  const id = useId();
  const { expanded, toggle } = useGroupExpansion(group, collapsed, keep);
  const rows = accounts.map((account) => ({ ...account, id: `${id}${account.account}` }));

  return (
    <>
      <tr className={BUDGET_ROW}>
        <th scope="row" className={`${BUDGET_NAME} font-semibold`}>
          <GroupToggle name={name} expanded={expanded} controls={rows.map((row) => row.id).join(' ')} onToggle={toggle} />
        </th>
        <FigureCells figures={figures} bars={bars} subtotal />
      </tr>
      {rows.map(({ id: rowId, ...row }) => (
        <BudgetAccountRow key={row.account} {...row} bars={bars} id={rowId} hidden={!expanded} grouped />
      ))}
    </>
  );
}
