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
import { IncomeStatementTrendChart } from './income-statement-trend-chart';
import { SkeletonBlock, SkeletonSection } from './skeleton';
import { DANGER_TEXT, LINK, MUTED_TEXT, TREND_CHART_FRAME, TREND_PANEL } from './text-classes';
import { useMonthLabel } from './use-month-label';

const TABLE = `w-full table-fixed ${typeClasses['body-sm']}`;
const COLUMN_HEADING = 'py-2 pl-1 text-right align-bottom font-semibold first:w-[19%] first:pl-0 first:text-left wide:pl-2';
const NAME = 'py-2 text-left';
const AMOUNT = `py-2 pl-1 text-right wrap-anywhere wide:pl-2 ${typeClasses['figure-sm']} wide:text-figure`;
const MONTH_ROW = 'border-b border-border last:border-b-0';
const TOTAL_ROW = 'border-b-2 border-border font-semibold';
const AMOUNT_COLUMNS = ['revenue', 'expense', 'netIncome'];
const HEADER_ROW = 'border-b border-border';
const SKELETON_ROWS = [TOTAL_ROW, MONTH_ROW, MONTH_ROW];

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
        <tr className={HEADER_ROW}>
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
      <IncomeStatementTrendChart months={answer.shown.months} />
      <TrendTable total={answer.shown.total} months={answer.shown.months} />
    </section>
  );
}

function SkeletonCells(): ReactNode {
  return (
    <>
      <td className={NAME}>
        <SkeletonBlock className="h-5 w-3/4" />
      </td>
      {AMOUNT_COLUMNS.map((column) => (
        <td key={column} className={AMOUNT}>
          <SkeletonBlock className="ml-auto h-5 w-3/4" />
        </td>
      ))}
    </>
  );
}

function SkeletonTable(): ReactNode {
  return (
    <table aria-hidden="true" className={TABLE}>
      <thead>
        <tr className={HEADER_ROW}>
          <th className={COLUMN_HEADING}>
            <SkeletonBlock className="h-5 w-1/2" />
          </th>
          {AMOUNT_COLUMNS.map((column) => (
            <th key={column} className={COLUMN_HEADING}>
              <SkeletonBlock className="ml-auto h-5 w-3/4" />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {SKELETON_ROWS.map((row, index) => (
          <tr key={index} className={row}>
            <SkeletonCells />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function IncomeStatementTrendSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('incomeStatementTrendPage.title') })}
      className={TREND_PANEL}
    >
      <SkeletonBlock className={TREND_CHART_FRAME} />
      <SkeletonBlock className="mx-auto mt-2 h-7 w-2/3" />
      <SkeletonTable />
    </SkeletonSection>
  );
}
