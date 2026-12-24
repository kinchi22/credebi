import Link from 'next/link';
import { type AccountId, type AccountType, type BudgetReportOutput, type BudgetSectionOutput } from '@repo/contracts';
import { calendarMonth } from '@repo/core/entries';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { type BudgetAnswer } from '../server/budget';
import { type Shown } from '../server/report-outcome';
import { accountSearchPath, BUDGET_PLAN_PATH, pathWithQuery } from '../server/return-path';
import { BUDGET_NAME, BUDGET_ROW, BudgetAccountRow, BudgetGroupRows, FigureCells } from './budget-rows';
import { PRIMARY_BUTTON } from './control-classes';
import { type KeepCollapsed } from './statement-group';
import { DANGER_TEXT } from './text-classes';
import { Band } from './type-band';

const TABLE = `w-full border-collapse max-wide:block max-wide:[&>tbody]:block max-wide:[&>thead]:block ${typeClasses['body-sm']}`;
const CAPTION = 'mb-2 text-left max-wide:block';
const COLUMN = `pl-2 text-right font-medium text-text-muted ${typeClasses['body-dense']}`;

const EXPENSE: AccountType = 'expense';
const REVENUE: AccountType = 'revenue';

function BudgetHead({ name }: { readonly name: string }): ReactNode {
  const t = useTranslations('budget');
  return (
    <thead>
      <tr className={BUDGET_ROW}>
        <th scope="col" className="sr-only">
          {name}
        </th>
        {(['budget', 'actual', 'difference', 'percentage'] as const).map((column) => (
          <th key={column} scope="col" className={COLUMN}>
            {t(column)}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function SummaryTable({ report }: { readonly report: BudgetReportOutput }): ReactNode {
  const t = useTranslations('budget');
  const rows = [
    { label: t('totalRevenue'), figures: report.revenue },
    { label: t('totalExpense'), figures: report.expense },
    { label: t('netIncome'), figures: report.netIncome },
  ];
  return (
    <div className={PANEL}>
      <table className={TABLE}>
        <caption className={`${CAPTION} ${PANEL_TITLE}`}>{t('summary')}</caption>
        <BudgetHead name={t('summary')} />
        <tbody>
          {rows.map(({ label, figures }) => (
            <tr key={label} className={BUDGET_ROW}>
              <th scope="row" className={`${BUDGET_NAME} font-semibold`}>
                {label}
              </th>
              <FigureCells figures={figures} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type SectionTableProps = {
  readonly accountType: AccountType;
  readonly section: BudgetSectionOutput;
  readonly hrefOf: (account: AccountId) => string;
  readonly keep: KeepCollapsed;
};

function SectionTable({ accountType, section, hrefOf, keep }: SectionTableProps): ReactNode {
  const id = useId();
  const t = useTranslations('statementTable');
  return (
    <div className={PANEL}>
      <table className={TABLE}>
        <caption className={CAPTION}>
          <Band accountType={accountType} id={id} className="px-3 py-2" />
        </caption>
        <BudgetHead name={t('account')} />
        <tbody>
          {section.rows.map((row) =>
            row.kind === 'account' ? (
              <BudgetAccountRow
                key={row.account}
                account={row.account}
                name={row.name}
                budget={row.budget}
                actual={row.actual}
                href={hrefOf(row.account)}
              />
            ) : (
              <BudgetGroupRows
                key={row.group}
                group={row.group}
                name={row.name}
                collapsed={row.collapsed}
                budget={row.budget}
                actual={row.actual}
                accounts={row.accounts.map(({ account, name, budget, actual }) => ({
                  account,
                  name,
                  budget,
                  actual,
                  href: hrefOf(account),
                }))}
                keep={keep}
              />
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

export type BudgetOutcomeProps = {
  readonly answer: Shown<BudgetAnswer>;
  readonly keep: KeepCollapsed;
};

export function BudgetOutcome({ answer, keep }: BudgetOutcomeProps): ReactNode {
  const t = useTranslations('budget');
  if (answer.outcome !== 'answered') {
    return (
      <p role="alert" className={DANGER_TEXT}>
        {t('refused')}
      </p>
    );
  }
  const { month, shown: report } = answer;
  const period = calendarMonth(`${month}-01`);
  const hrefOf = (account: AccountId): string => accountSearchPath(account, period);

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={pathWithQuery(BUDGET_PLAN_PATH, { month })}
        className={`inline-flex items-center self-end ${PRIMARY_BUTTON}`}
      >
        {t('plan')}
      </Link>
      <SummaryTable report={report} />
      <SectionTable accountType={EXPENSE} section={report.expense} hrefOf={hrefOf} keep={keep} />
      <SectionTable accountType={REVENUE} section={report.revenue} hrefOf={hrefOf} keep={keep} />
    </div>
  );
}
