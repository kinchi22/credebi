'use client';

import { useRouter } from 'next/navigation';
import { type AccountId, type AccountType, type BudgetPlanOutput, type Money, type SaveBudgetRequest } from '@repo/contracts';
import {
  amountOfText,
  amountsChanged,
  amountTextsOf,
  planAccounts,
  plannedTotals,
  type PlanAccountRow,
  type PlannedParts,
  type PlanRow,
  type PlannedTotals,
} from '@repo/core/budget';
import { MONEY_ZERO } from '@repo/core/money';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition, type SyntheticEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { type BudgetSave } from '../server/budget';
import { BUDGET_PATH, pathWithQuery } from '../server/return-path';
import { formatAmount } from './amount';
import { AmountRow, ROW_CLASSES, type AmountRowVariant } from './amount-row';
import { PLAN_COLUMNS } from './budget-row-classes';
import { calculatedText, type ZeroAmount } from './calculated-amount';
import { CalculatingInput } from './calculating-input';
import { FixedIconAfterName, FixedMark } from './fixed-mark';
import { BUTTON, PRIMARY_BUTTON } from './control-classes';
import { GuardedLink } from './guarded-link';
import { focusAfterLock } from './focus-after-lock';
import { leftWhileSaving } from './held-traversal';
import { HeldUntilHydrated } from './held-until-hydrated';
import { useLeaveGuard, useUnsavedInput } from './leave-guard';
import { DANGER_TEXT } from './text-classes';
import { UNDER_TOP_BAR } from './top-bar-classes';
import { Band } from './type-band';
import { FormLock } from './use-form-lock';

export type SaveBudgetAction = (request: SaveBudgetRequest) => Promise<BudgetSave>;

const TABLE = `w-full border-collapse ${typeClasses['body-sm']}`;
const AMOUNT_CELL = 'w-36 py-1 max-wide:w-28';
const COLUMN = `text-right font-normal text-text-muted ${typeClasses['body-dense']}`;
const LAST_MONTH_CELL = `py-2 pr-3 text-right whitespace-nowrap text-text-muted ${typeClasses['figure-sm']}`;
const SUMMARY = `sticky z-10 ${UNDER_TOP_BAR} ${PANEL}`;

const NOT_SAVED = {
  refused: 'saveRefused',
  tooLarge: 'tooLarge',
  signedOut: 'signedOut',
  failed: 'notSaved',
} as const satisfies Readonly<Record<Exclude<BudgetSave['outcome'], 'saved'>, string>>;

const EXPENSE: AccountType = 'expense';
const REVENUE: AccountType = 'revenue';
const GROUP_NAME = 'block py-2';
const GROUP: AmountRowVariant = 'group';
const TOTAL: AmountRowVariant = 'total';
const PART: AmountRowVariant = 'part';
const ZERO: ZeroAmount = 'accepted';

type Typed = ReadonlyMap<AccountId, string>;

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

type ColumnHeadsProps = {
  readonly name: string;
  readonly withLastMonth?: boolean;
};

function ColumnHeads({ name, withLastMonth = false }: ColumnHeadsProps): ReactNode {
  const t = useTranslations('budget');
  return (
    <thead>
      <tr>
        <th scope="col">
          <span className="sr-only">{name}</span>
        </th>
        {withLastMonth ? (
          <th scope="col" className={`${COLUMN} pr-3`}>
            {t('lastMonth')}
          </th>
        ) : null}
        <th scope="col" className={withLastMonth ? COLUMN : undefined}>
          <span className={withLastMonth ? undefined : 'sr-only'}>{t('budget')}</span>
        </th>
      </tr>
    </thead>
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
          <AmountRow label={t('totalRevenue')} amount={totals.revenue} />
          <AmountRow label={t('totalExpense')} amount={totals.expense} />
          <AmountRow label={t('netIncome')} amount={totals.netIncome} variant={TOTAL} />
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
  readonly withLastMonth: boolean;
};

function AmountFieldRow({ row, typed, onType, withLastMonth, grouped = false }: AmountFieldRowProps): ReactNode {
  const t = useTranslations('budget');
  const text = typed.get(row.account) ?? '';
  const classes = ROW_CLASSES[grouped ? 'grouped' : 'account'];
  return (
    <tr className={classes.row}>
      <th scope="row" className={classes.label}>
        {row.name}
        {row.fixed ? <FixedMark /> : null}
      </th>
      {withLastMonth ? <td className={LAST_MONTH_CELL}>{formatAmount(row.lastActual)}</td> : null}
      <td className={AMOUNT_CELL}>
        <CalculatingInput
          zero={ZERO}
          pattern="[0-9]*"
          title={t('invalidAmount')}
          aria-label={t('amountOf', { account: row.name })}
          aria-invalid={!amountOfText(text).ok}
          autoComplete="off"
          placeholder={formatAmount(MONEY_ZERO)}
          value={text}
          onAmountChange={(amount) => {
            onType(row.account, amount);
          }}
        />
      </td>
    </tr>
  );
}

type PlanTableProps = {
  readonly accountType: AccountType;
  readonly totalLabel: string;
  readonly total: Money | undefined;
  readonly fixedLabel: string;
  readonly variableLabel: string;
  readonly parts: PlannedParts;
  readonly withLastMonth: boolean;
  readonly rows: readonly PlanRow[];
  readonly totals: PlannedTotals;
  readonly typed: Typed;
  readonly onType: (account: AccountId, text: string) => void;
};

function PlanTable({ accountType, totalLabel, total, fixedLabel, variableLabel, parts, withLastMonth, rows, totals, typed, onType }: PlanTableProps): ReactNode {
  const id = useId();
  const t = useTranslations('statementTable');
  return (
    <div className={PANEL}>
      <table className={TABLE}>
        <caption className="mb-2">
          <Band accountType={accountType} id={id} className="px-3 py-2" />
        </caption>
        <ColumnHeads name={t('account')} withLastMonth={withLastMonth} />
        <tbody>
          {rows.flatMap((row) =>
            row.kind === 'account'
              ? [<AmountFieldRow key={row.account} row={row} typed={typed} onType={onType} withLastMonth={withLastMonth} />]
              : [
                  <AmountRow
                    key={row.group}
                    label={<span className={GROUP_NAME}>{row.name}</span>}
                    blankBeforeAmount={withLastMonth}
                    amount={totals.groups.get(row.group)}
                    variant={GROUP}
                  />,
                  ...row.accounts.map((account) => (
                    <AmountFieldRow key={account.account} row={account} typed={typed} onType={onType} withLastMonth={withLastMonth} grouped />
                  )),
                ],
          )}
        </tbody>
        <tfoot>
          <AmountRow label={totalLabel} blankBeforeAmount={withLastMonth} amount={total} variant={TOTAL} />
          <AmountRow
            label={fixedLabel}
            mark={<FixedIconAfterName />}
            blankBeforeAmount={withLastMonth}
            amount={parts.fixed}
            variant={PART}
          />
          <AmountRow label={variableLabel} blankBeforeAmount={withLastMonth} amount={parts.variable} variant={PART} />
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
  const [typed, setTyped] = useState<Typed>(() => amountTextsOf(plan, 'budget'));
  const [saved, setSaved] = useState<Typed>(typed);
  const guard = useLeaveGuard();
  const changed = amountsChanged(saved, typed);
  const form = useRef<HTMLFormElement>(null);
  const focusedBeforeSaving = useRef<HTMLElement | null>(null);
  const cancelId = useId();
  const restoreFocus = useCallback((): void => {
    const held = focusedBeforeSaving.current;
    const target = focusAfterLock<HTMLElement>(held, document.getElementById(cancelId));
    target?.focus();
    if (target === held) {
      focusedBeforeSaving.current = null;
    }
  }, [cancelId]);
  useUnsavedInput(
    useMemo(
      () => (changed ? { kind: 'budgetPlan', dirty: () => true, holdsTraversals: true, restoreFocus } : undefined),
      [changed, restoreFocus],
    ),
  );
  const [failure, setFailure] = useState<'invalidAmount' | (typeof NOT_SAVED)[keyof typeof NOT_SAVED]>();
  const [pending, startTransition] = useTransition();
  const viewPath = pathWithQuery(BUDGET_PATH, { from: month, to: month });
  const totals = plannedTotals(plan, typed);
  const tooLarge = totals.revenue === undefined || totals.expense === undefined;
  const refusal = tooLarge ? 'tooLarge' : failure;

  useEffect(() => {
    if (pending || failure === undefined) {
      return;
    }
    if (document.activeElement === document.body) {
      focusedBeforeSaving.current?.focus();
    }
    if (form.current?.contains(document.activeElement) === true) {
      focusedBeforeSaving.current = null;
    }
  }, [pending, failure]);

  const onType = (account: AccountId, text: string): void => {
    setTyped((current) => new Map(current).set(account, text));
  };

  const fill = (): void => {
    setFailure(undefined);
    setTyped(amountTextsOf(plan, 'lastBudget'));
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const calculated: Typed = new Map(
      [...typed].map(([account, text]) => [account, calculatedText(text, ZERO)]),
    );
    flushSync(() => {
      setTyped(calculated);
    });
    if (!event.currentTarget.reportValidity() || tooLarge) {
      return;
    }
    const amounts = amountsOf(planAccounts(plan), calculated);
    if (amounts === undefined) {
      setFailure('invalidAmount');
      return;
    }
    setFailure(undefined);
    const focused = document.activeElement;
    focusedBeforeSaving.current = focused instanceof HTMLElement && focused !== document.body ? focused : null;
    const askedToLeave = guard.watchLeaving();
    const startedAt = window.location.href;
    startTransition(async () => {
      const outcome = await save({ month, amounts }).then(
        (saved) => saved.outcome,
        (): BudgetSave['outcome'] => 'failed',
      );
      if (outcome === 'saved') {
        setSaved(calculated);
        focusedBeforeSaving.current = null;
        if (leftWhileSaving(askedToLeave(), startedAt, window.location.href)) {
          guard.settle();
        } else {
          router.push(viewPath);
        }
      } else {
        setFailure(NOT_SAVED[outcome]);
      }
    });
  };

  return (
    <div className="relative">
      <HeldUntilHydrated>
        <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-end gap-3">
            {refusal === undefined ? null : (
              <p role="alert" className={`mr-auto ${DANGER_TEXT}`}>
                {t(refusal)}
              </p>
            )}
            {plan.hasLastMonth ? (
              <button type="button" disabled={pending} onClick={fill} className={BUTTON}>
                {t('fill')}
              </button>
            ) : null}
            <GuardedLink id={cancelId} href={viewPath} className={`inline-flex items-center ${BUTTON}`}>
              {t('cancel')}
            </GuardedLink>
            <button type="submit" disabled={pending} className={PRIMARY_BUTTON}>
              {pending ? t('saving') : t('save')}
            </button>
          </div>
          <Summary totals={totals} />
          <FormLock value={pending}>
            <div className={PLAN_COLUMNS}>
              <PlanTable
                accountType={EXPENSE}
                totalLabel={t('totalExpense')}
                total={totals.expense}
                fixedLabel={t('fixedExpense')}
                variableLabel={t('variableExpense')}
                parts={totals.parts.expense}
                withLastMonth={plan.hasLastMonth}
                rows={plan.expense}
                totals={totals}
                typed={typed}
                onType={onType}
              />
              <PlanTable
                accountType={REVENUE}
                totalLabel={t('totalRevenue')}
                total={totals.revenue}
                fixedLabel={t('fixedRevenue')}
                variableLabel={t('variableRevenue')}
                parts={totals.parts.revenue}
                withLastMonth={plan.hasLastMonth}
                rows={plan.revenue}
                totals={totals}
                typed={typed}
                onType={onType}
              />
            </div>
          </FormLock>
        </form>
      </HeldUntilHydrated>
    </div>
  );
}
