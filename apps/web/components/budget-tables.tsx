import Link from 'next/link';
import { type AccountId, type BudgetReportOutput, type BudgetSectionOutput } from '@repo/contracts';
import { type BudgetFigures } from '@repo/core/budget';
import { daysOfRange, MOST_RANGE_MONTHS } from '@repo/core/entries';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { useId, type CSSProperties, type ReactNode } from 'react';
import { type BudgetAnswer } from '../server/budget';
import { type Shown } from '../server/report-outcome';
import { accountSearchPath, BUDGET_PLAN_PATH, pathWithQuery } from '../server/return-path';
import { drawsBar, scaleOf, type BarKind } from './budget-bar';
import { budgetColumnWidthsOf, figuresOfRows } from './budget-figures';
import { SUBGRID, BUDGET_NAME, BUDGET_ROW } from './budget-row-classes';
import { BudgetAccountRow, BudgetGroupRows, FigureCells } from './budget-rows';
import { PRIMARY_BUTTON } from './control-classes';
import { FixedIconAfterName } from './fixed-mark';
import { type KeepCollapsed } from './statement-group';
import { DANGER_TEXT } from './text-classes';
import { Band } from './type-band';
import { UnbudgetedWarning } from './unbudgeted-warning';

const TABLE = `grid w-full grid-cols-[minmax(0,1fr)_auto_auto] gap-x-2.5 wide:grid-cols-[minmax(0,min(150px,30%))_auto_1fr_auto] ${typeClasses['body-sm']}`;
const CAPTION = 'col-span-full mb-2 text-left';

const columnStyleOf = (report: BudgetReportOutput): CSSProperties => {
  const { budget, actualPixels, difference, percentage } = budgetColumnWidthsOf(report);
  return {
    '--budget-width': `${String(budget)}ch`,
    '--actual-width': `${String(actualPixels)}px`,
    '--difference-width': `${String(difference)}ch`,
    '--percentage-width': `${String(percentage)}ch`,
  } as CSSProperties;
};

const EXPENSE = 'expense' as const;
const REVENUE = 'revenue' as const;

function BudgetHead({ name }: { readonly name: string }): ReactNode {
  const t = useTranslations('budget');
  return (
    <thead className="sr-only">
      <tr>
        <th scope="col">{name}</th>
        {(['budget', 'actual', 'difference', 'percentage'] as const).map((column) => (
          <th key={column} scope="col">
            {t(column)}
          </th>
        ))}
      </tr>
    </thead>
  );
}

type SummaryRow = {
  readonly kind: BarKind;
  readonly label: string;
  readonly mark?: ReactNode;
  readonly figures: BudgetFigures;
  readonly part?: boolean;
};

function SummaryTable({ report }: { readonly report: BudgetReportOutput }): ReactNode {
  const t = useTranslations('budget');
  const sectionRows = (
    kind: typeof REVENUE | typeof EXPENSE,
    label: string,
    fixedLabel: string,
    variableLabel: string,
  ): readonly SummaryRow[] => {
    const section = report[kind];
    return [
      { kind, label, figures: section },
      { kind, label: fixedLabel, mark: <FixedIconAfterName />, figures: section.fixed, part: true },
      { kind, label: variableLabel, figures: section.variable, part: true },
    ];
  };
  const rows: readonly SummaryRow[] = [
    ...sectionRows(REVENUE, t('totalRevenue'), t('fixedRevenue'), t('variableRevenue')),
    ...sectionRows(EXPENSE, t('totalExpense'), t('fixedExpense'), t('variableExpense')),
    { kind: 'net', label: t('netIncome'), figures: report.netIncome },
  ];
  const scale = scaleOf(rows.filter(({ kind, figures }) => drawsBar(kind, figures)).map(({ figures }) => figures));
  return (
    <div className={PANEL}>
      <table className={TABLE}>
        <caption className={`${CAPTION} ${PANEL_TITLE}`}>{t('summary')}</caption>
        <BudgetHead name={t('summary')} />
        <tbody className={SUBGRID}>
          {rows.map(({ kind, label, mark, figures, part = false }) => (
            <tr key={label} className={BUDGET_ROW}>
              <th scope="row" className={`${BUDGET_NAME} py-2 ${part ? 'pl-4 font-normal' : 'font-semibold'}`}>
                {label}
                {mark}
              </th>
              <FigureCells figures={figures} bars={{ kind, scale }} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type SectionTableProps = {
  readonly accountType: 'revenue' | 'expense';
  readonly section: BudgetSectionOutput;
  readonly hrefOf: (account: AccountId) => string;
  readonly keep: KeepCollapsed;
};

function SectionTable({ accountType, section, hrefOf, keep }: SectionTableProps): ReactNode {
  const id = useId();
  const t = useTranslations('statementTable');
  const bars = {
    kind: accountType,
    scale: scaleOf(figuresOfRows(section.rows)),
  };
  return (
    <div className={PANEL}>
      <table className={TABLE}>
        <caption className={CAPTION}>
          <Band accountType={accountType} id={id} className="px-3 py-2" />
        </caption>
        <BudgetHead name={t('account')} />
        <tbody className={SUBGRID}>
          {section.rows.map((row) =>
            row.kind === 'account' ? (
              <BudgetAccountRow
                key={row.account}
                bars={bars}
                account={row.account}
                name={row.name}
                fixed={row.fixed}
                budget={row.budget}
                actual={row.actual}
                href={hrefOf(row.account)}
              />
            ) : (
              <BudgetGroupRows
                key={row.group}
                bars={bars}
                group={row.group}
                name={row.name}
                collapsed={row.collapsed}
                budget={row.budget}
                actual={row.actual}
                accounts={row.accounts.map(({ account, name, fixed, budget, actual }) => ({
                  account,
                  name,
                  fixed,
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
        {answer.outcome === 'tooLarge' ? t('periodTooLarge') : t('periodRefused', { most: String(MOST_RANGE_MONTHS) })}
      </p>
    );
  }
  const { range, shown: report } = answer;
  const period = daysOfRange(range);
  const hrefOf = (account: AccountId): string => accountSearchPath(account, period);
  const oneMonth = range.from === range.to;
  const warned = report.unbudgetedMonths.length > 0;

  return (
    <div className="flex flex-col gap-4" style={columnStyleOf(report)}>
      {oneMonth || warned ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {warned ? <UnbudgetedWarning months={report.unbudgetedMonths} /> : null}
          {oneMonth ? (
            <Link
              href={pathWithQuery(BUDGET_PLAN_PATH, { month: range.from })}
              className={`ml-auto inline-flex items-center ${PRIMARY_BUTTON}`}
            >
              {t('plan')}
            </Link>
          ) : null}
        </div>
      ) : null}
      <SummaryTable report={report} />
      <SectionTable accountType={EXPENSE} section={report.expense} hrefOf={hrefOf} keep={keep} />
      <SectionTable accountType={REVENUE} section={report.revenue} hrefOf={hrefOf} keep={keep} />
    </div>
  );
}
