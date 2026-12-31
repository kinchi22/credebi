import Link from 'next/link';
import {
  INCOME_STATEMENT_FIELDS,
  type IncomeStatementAmountsOutput,
  type IncomeStatementTrendOutput,
  type Money,
} from '@repo/contracts';
import { daysOfRange, MOST_RANGE_MONTHS } from '@repo/core/entries';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type MonthRangeAnswer } from '../server/month-range';
import { type Shown } from '../server/report-outcome';
import { INCOME_STATEMENT_PATH, pathWithQuery } from '../server/return-path';
import { formatAmount } from './amount';
import { SkeletonRows, SkeletonSection } from './skeleton';
import { DANGER_TEXT, LINK, MUTED_TEXT, TREND_PANEL } from './text-classes';
import { useMonthLabel } from './use-month-label';

const TABLE = `w-full table-fixed ${typeClasses['body-sm']}`;
const COLUMN_HEADING = 'py-2 pl-1 text-right align-bottom font-semibold first:w-[19%] first:pl-0 first:text-left wide:pl-2';
const NAME = 'py-2 text-left';
const AMOUNT = `py-2 pl-1 text-right wrap-anywhere wide:pl-2 ${typeClasses['figure-sm']} wide:text-figure`;
const MONTH_ROW = 'border-b border-border last:border-b-0';
const TOTAL_ROW = 'border-b-2 border-border font-semibold';

function AmountCells({ revenue, expense, netIncome }: IncomeStatementAmountsOutput): ReactNode {
  const cell = (amount: Money): ReactNode => (
    <td className={AMOUNT}>
      <span className={amount < 0 ? 'text-danger' : undefined}>{formatAmount(amount)}</span>
    </td>
  );
  return (
    <>
      {cell(revenue)}
      {cell(expense)}
      {cell(netIncome)}
    </>
  );
}

function statementPath(month: string): string {
  const { from, to } = daysOfRange({ from: month, to: month });
  return pathWithQuery(INCOME_STATEMENT_PATH, {
    [INCOME_STATEMENT_FIELDS.from]: from,
    [INCOME_STATEMENT_FIELDS.to]: to,
  });
}

function TrendTable({ total, months }: Pick<IncomeStatementTrendOutput, 'total' | 'months'>): ReactNode {
  const t = useTranslations();
  const monthLabel = useMonthLabel();

  return (
    <table className={TABLE}>
      <caption className="sr-only">{t('incomeStatementTrendPage.title')}</caption>
      <thead>
        <tr className="border-b border-border">
          <th scope="col" className={COLUMN_HEADING}>
            {t('incomeStatementTrend.month')}
          </th>
          <th scope="col" className={COLUMN_HEADING}>
            {t('incomeStatement.totalRevenue')}
          </th>
          <th scope="col" className={COLUMN_HEADING}>
            {t('incomeStatement.totalExpense')}
          </th>
          <th scope="col" className={COLUMN_HEADING}>
            {t('incomeStatement.netIncome')}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr className={TOTAL_ROW}>
          <th scope="row" className={NAME}>
            {t('incomeStatementTrend.total')}
          </th>
          <AmountCells {...total} />
        </tr>
        {months.map(({ month, ...amounts }) => (
          <tr key={month} className={MONTH_ROW}>
            <th scope="row" className={`${NAME} font-normal`}>
              <Link href={statementPath(month)} className={LINK}>
                {monthLabel(month)}
              </Link>
            </th>
            <AmountCells {...amounts} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type IncomeStatementTrendOutcomeProps = {
  readonly answer: Shown<MonthRangeAnswer<IncomeStatementTrendOutput>>;
};

export function IncomeStatementTrendOutcome({ answer }: IncomeStatementTrendOutcomeProps): ReactNode {
  const t = useTranslations('incomeStatementTrend');
  if (answer.outcome !== 'answered') {
    return (
      <p role="alert" className={DANGER_TEXT}>
        {t('refused', { most: String(MOST_RANGE_MONTHS) })}
      </p>
    );
  }
  if (!answer.shown.recorded) {
    return <p className={MUTED_TEXT}>{t('nothingInRange')}</p>;
  }
  return (
    <section className={TREND_PANEL}>
      <TrendTable total={answer.shown.total} months={answer.shown.months} />
    </section>
  );
}

export function IncomeStatementTrendSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('incomeStatementTrendPage.title') })}
      className={`flex flex-col gap-2 ${TREND_PANEL}`}
    >
      <SkeletonRows />
    </SkeletonSection>
  );
}
