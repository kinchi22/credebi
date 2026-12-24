'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type AccountId, type AccountType, type BudgetPlanOutput, type Money, type SaveBudgetRequest } from '@repo/contracts';
import { amountOfText, plannedTotals, type PlanAccountRow, type PlanRow, type PlannedTotals } from '@repo/core/budget';
import { MONEY_ZERO } from '@repo/core/money';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { useId, useState, useTransition, type SyntheticEvent, type ReactNode } from 'react';
import { type BudgetSave } from '../server/budget';
import { BUDGET_PATH, pathWithQuery } from '../server/return-path';
import { formatAmount } from './amount';
import { BUTTON, CONTROL, PRIMARY_BUTTON } from './control-classes';
import { HeldUntilHydrated } from './held-until-hydrated';
import { DANGER_TEXT } from './text-classes';
import { Band } from './type-band';

export type SaveBudgetAction = (request: SaveBudgetRequest) => Promise<BudgetSave>;

const TABLE = `w-full border-collapse ${typeClasses['body-sm']}`;
const ROW = 'border-b border-border last:border-b-0';
const NAME = 'py-2 pr-3 text-left wrap-anywhere';
const FIGURE = `py-2 text-right whitespace-nowrap ${typeClasses.figure}`;
const AMOUNT_CELL = 'w-36 py-1';
const SUMMARY = `sticky top-0 z-10 in-[body:has([data-top-bar=shown])]:max-wide:top-14 transition-[top] duration-200 motion-reduce:transition-none ${PANEL}`;

const EXPENSE: AccountType = 'expense';
const REVENUE: AccountType = 'revenue';

type Typed = ReadonlyMap<AccountId, string>;

const accountsOf = (rows: readonly PlanRow[]): readonly PlanAccountRow[] =>
  rows.flatMap((row) => (row.kind === 'account' ? [row] : row.accounts));

function amountsOf(accounts: readonly PlanAccountRow[], typed: Typed): SaveBudgetRequest['amounts'] | undefined {
  const amounts: SaveBudgetRequest['amounts'] = [];
  for (const { account } of accounts) {
    const amount = amountOfText(typed.get(account) ?? '');
    if (!amount.ok) {
      return undefined;
    }
    if (amount.value > 0) {
      amounts.push({ account, amount: amount.value });
    }
  }
  return amounts;
}

function ColumnHeads({ name }: { readonly name: string }): ReactNode {
  const t = useTranslations('budget');
  return (
    <thead>
      <tr>
        <th scope="col" className="sr-only">
          {name}
        </th>
        <th scope="col" className="sr-only">
          {t('budget')}
        </th>
      </tr>
    </thead>
  );
}

function TotalRow({ label, amount, className }: { readonly label: string; readonly amount: Money; readonly className: string }): ReactNode {
  return (
    <tr className={className}>
      <th scope="row" className={`${NAME} font-semibold`}>
        {label}
      </th>
      <td className={FIGURE}>{formatAmount(amount)}</td>
    </tr>
  );
}

function Summary({ totals }: { readonly totals: PlannedTotals }): ReactNode {
  const t = useTranslations('budget');
  return (
    <div className={SUMMARY}>
      <table className={TABLE}>
        <caption className={`mb-1 text-left ${PANEL_TITLE}`}>{t('summary')}</caption>
        <ColumnHeads name={t('summary')} />
        <tbody>
          <TotalRow label={t('totalRevenue')} amount={totals.revenue} className={ROW} />
          <TotalRow label={t('totalExpense')} amount={totals.expense} className={ROW} />
          <TotalRow label={t('netIncome')} amount={totals.netIncome} className={ROW} />
        </tbody>
      </table>
    </div>
  );
}

type AmountFieldRowProps = {
  readonly row: PlanAccountRow;
  readonly typed: Typed;
  readonly onType: (account: AccountId, text: string) => void;
  readonly grouped?: boolean;
};

function AmountFieldRow({ row, typed, onType, grouped = false }: AmountFieldRowProps): ReactNode {
  const t = useTranslations('budget');
  const text = typed.get(row.account) ?? '';
  return (
    <tr className={ROW}>
      <th scope="row" className={`${NAME} font-normal ${grouped ? 'pl-4' : ''}`}>
        {row.name}
      </th>
      <td className={AMOUNT_CELL}>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          title={t('invalidAmount')}
          aria-label={t('amountOf', { account: row.name })}
          aria-invalid={!amountOfText(text).ok}
          autoComplete="off"
          placeholder={formatAmount(MONEY_ZERO)}
          value={text}
          onChange={(event) => {
            onType(row.account, event.target.value);
          }}
          className={`${CONTROL} w-full min-w-0 text-right ${typeClasses.figure}`}
        />
      </td>
    </tr>
  );
}

type PlanTableProps = {
  readonly accountType: AccountType;
  readonly totalLabel: string;
  readonly total: Money;
  readonly rows: readonly PlanRow[];
  readonly totals: PlannedTotals;
  readonly typed: Typed;
  readonly onType: (account: AccountId, text: string) => void;
};

function PlanTable({ accountType, totalLabel, total, rows, totals, typed, onType }: PlanTableProps): ReactNode {
  const id = useId();
  const t = useTranslations('statementTable');
  return (
    <div className={PANEL}>
      <table className={TABLE}>
        <caption className="mb-2">
          <Band accountType={accountType} id={id} className="px-3 py-2" />
        </caption>
        <ColumnHeads name={t('account')} />
        <tbody>
          {rows.flatMap((row) =>
            row.kind === 'account'
              ? [<AmountFieldRow key={row.account} row={row} typed={typed} onType={onType} />]
              : [
                  <TotalRow key={row.group} label={row.name} amount={totals.groups.get(row.group) ?? MONEY_ZERO} className={ROW} />,
                  ...row.accounts.map((account) => (
                    <AmountFieldRow key={account.account} row={account} typed={typed} onType={onType} grouped />
                  )),
                ],
          )}
        </tbody>
        <tfoot>
          <TotalRow label={totalLabel} amount={total} className="border-t-2 border-border" />
        </tfoot>
      </table>
    </div>
  );
}

export type BudgetPlanFormProps = {
  readonly month: string;
  readonly plan: BudgetPlanOutput;
  readonly save: SaveBudgetAction;
};

export function BudgetPlanForm({ month, plan, save }: BudgetPlanFormProps): ReactNode {
  const t = useTranslations('budget');
  const router = useRouter();
  const [typed, setTyped] = useState<Typed>(
    () =>
      new Map(
        [...accountsOf(plan.expense), ...accountsOf(plan.revenue)].map(({ account, budget }) => [
          account,
          budget === 0 ? '' : String(budget),
        ]),
      ),
  );
  const [failure, setFailure] = useState<'invalidAmount' | 'notSaved'>();
  const [pending, startTransition] = useTransition();
  const viewPath = pathWithQuery(BUDGET_PATH, { month });
  const totals = plannedTotals(plan, typed);

  const onType = (account: AccountId, text: string): void => {
    setTyped((current) => new Map(current).set(account, text));
  };

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    const amounts = amountsOf([...accountsOf(plan.expense), ...accountsOf(plan.revenue)], typed);
    if (amounts === undefined) {
      setFailure('invalidAmount');
      return;
    }
    setFailure(undefined);
    startTransition(async () => {
      const outcome = await save({ month, amounts }).then(
        (saved) => saved.outcome,
        (): BudgetSave['outcome'] => 'rejected',
      );
      if (outcome === 'saved') {
        router.push(viewPath);
      } else {
        setFailure('notSaved');
      }
    });
  };

  return (
    <div className="relative">
      <HeldUntilHydrated>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-end gap-3">
            {failure === undefined ? null : (
              <p role="alert" className={`mr-auto ${DANGER_TEXT}`}>
                {t(failure)}
              </p>
            )}
            <Link href={viewPath} className={`inline-flex items-center ${BUTTON}`}>
              {t('cancel')}
            </Link>
            <button type="submit" disabled={pending} className={PRIMARY_BUTTON}>
              {t('save')}
            </button>
          </div>
          <Summary totals={totals} />
          <PlanTable
            accountType={EXPENSE}
            totalLabel={t('totalExpense')}
            total={totals.expense}
            rows={plan.expense}
            totals={totals}
            typed={typed}
            onType={onType}
          />
          <PlanTable
            accountType={REVENUE}
            totalLabel={t('totalRevenue')}
            total={totals.revenue}
            rows={plan.revenue}
            totals={totals}
            typed={typed}
            onType={onType}
          />
        </form>
      </HeldUntilHydrated>
    </div>
  );
}
