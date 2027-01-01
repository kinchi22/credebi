import Link from 'next/link';
import {
  INCOME_STATEMENT_FIELDS,
  type IncomeStatementAmountsOutput,
  type IncomeStatementTrendOutput,
  type Money,
  type TrendUnit,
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
import { IncomeStatementTrendSkeletonLegend } from './income-statement-trend-skeleton-legend';
import { SkeletonBlock, SkeletonOverContent, SkeletonSection } from './skeleton';
import { DANGER_TEXT, LINK, MUTED_TEXT, TREND_CHART_FRAME, TREND_PANEL } from './text-classes';
import { usePeriodLabel } from './use-period-label';
import { type ShownSeries } from './use-shown-series';

const PANELS = 'flex min-w-0 flex-col gap-4';
const TABLE = `w-full table-fixed ${typeClasses['body-sm']}`;
const COLUMN_HEADING = 'py-2 pl-1 text-right align-bottom font-semibold first:w-[19%] first:pl-0 first:text-left wide:pl-2';
const NAME = 'py-2 text-left';
const AMOUNT = `py-2 pl-1 text-right wrap-anywhere wide:pl-2 ${typeClasses['figure-sm']} wide:text-figure`;
const PERIOD_ROW = 'border-b border-border last:border-b-0';
const TOTAL_ROW = 'border-b-2 border-border font-semibold';
const HEADER_ROW = 'border-b border-border';
const SKELETON_ROWS = [TOTAL_ROW, PERIOD_ROW, PERIOD_ROW];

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

function statementPath(months: { readonly from: string; readonly to: string }): string {
  const { from, to } = daysOfRange(months);
  return pathWithQuery(INCOME_STATEMENT_PATH, {
    [INCOME_STATEMENT_FIELDS.from]: from,
    [INCOME_STATEMENT_FIELDS.to]: to,
  });
}

function useAmountHeadings(): readonly string[] {
  const t = useTranslations('incomeStatement');
  return [t('totalRevenue'), t('totalExpense'), t('netIncome')];
}

function TrendTable({ unit, total, periods }: Omit<IncomeStatementTrendOutput, 'recorded'>): ReactNode {
  const t = useTranslations();
  const periodLabel = usePeriodLabel(unit);
  const amountHeadings = useAmountHeadings();

  return (
    <table className={TABLE}>
      <caption className="sr-only">{t('incomeStatementTrendPage.title')}</caption>
      <thead>
        <tr className={HEADER_ROW}>
          <th scope="col" className={COLUMN_HEADING}>
            {t(`incomeStatementTrend.units.${unit}`)}
          </th>
          {amountHeadings.map((heading) => (
            <th key={heading} scope="col" className={COLUMN_HEADING}>
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className={TOTAL_ROW}>
          <th scope="row" className={NAME}>
            {t('incomeStatementTrend.total')}
          </th>
          <AmountCells {...total} />
        </tr>
        {periods.map((period) => (
          <tr key={period.from} className={PERIOD_ROW}>
            <th scope="row" className={`${NAME} font-normal`}>
              <Link href={statementPath(period)} className={LINK}>
                {periodLabel(period)}
              </Link>
            </th>
            <AmountCells {...period} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type IncomeStatementTrendOutcomeProps = {
  readonly answer: Shown<MonthRangeAnswer<IncomeStatementTrendOutput>>;
  readonly series: ShownSeries;
};

export function IncomeStatementTrendOutcome({ answer, series }: IncomeStatementTrendOutcomeProps): ReactNode {
  const t = useTranslations('incomeStatementTrend');
  if (answer.outcome !== 'answered') {
    return (
      <p role="alert" className={DANGER_TEXT}>
        {answer.outcome === 'tooLarge' ? t('tooLarge') : t('refused', { most: String(MOST_RANGE_MONTHS) })}
      </p>
    );
  }
  if (!answer.shown.recorded) {
    return <p className={MUTED_TEXT}>{t('nothingInRange')}</p>;
  }
  return (
    <div className={PANELS}>
      <section className={TREND_PANEL}>
        <IncomeStatementTrendChart unit={answer.shown.unit} periods={answer.shown.periods} series={series} />
      </section>
      <section className={TREND_PANEL}>
        <TrendTable unit={answer.shown.unit} total={answer.shown.total} periods={answer.shown.periods} />
      </section>
    </div>
  );
}

export function IncomeStatementTrendUnitRefusal(): ReactNode {
  const t = useTranslations('incomeStatementTrend');
  return (
    <p role="alert" className={DANGER_TEXT}>
      {t('refusedUnit')}
    </p>
  );
}

function SkeletonCells(): ReactNode {
  const amountHeadings = useAmountHeadings();
  return (
    <>
      <td className={NAME}>
        <SkeletonBlock className="h-5 w-3/4" />
      </td>
      {amountHeadings.map((heading) => (
        <td key={heading} className={AMOUNT}>
          <SkeletonBlock className="ml-auto h-5 w-3/4" />
        </td>
      ))}
    </>
  );
}

function SkeletonHeading({ name, amount }: { readonly name: string; readonly amount: boolean }): ReactNode {
  return (
    <th className={COLUMN_HEADING}>
      <SkeletonOverContent block={<SkeletonBlock className={`absolute bottom-0 h-5 w-3/4 ${amount ? 'right-0' : 'left-0'}`} />}>
        <span>{name}</span>
      </SkeletonOverContent>
    </th>
  );
}

function SkeletonTable({ unit }: { readonly unit: TrendUnit }): ReactNode {
  const t = useTranslations('incomeStatementTrend');
  const amountHeadings = useAmountHeadings();
  return (
    <table aria-hidden="true" className={TABLE}>
      <thead>
        <tr className={HEADER_ROW}>
          <SkeletonHeading name={t(`units.${unit}`)} amount={false} />
          {amountHeadings.map((heading) => (
            <SkeletonHeading key={heading} name={heading} amount />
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

export function IncomeStatementTrendSkeleton({ unit = 'month' }: { readonly unit?: TrendUnit | undefined }): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('incomeStatementTrendPage.title') })}
      className={PANELS}
    >
      <div className={TREND_PANEL}>
        <SkeletonBlock className={TREND_CHART_FRAME} />
        <SkeletonOverContent block={<SkeletonBlock className="absolute inset-x-1/6 top-3 bottom-1" />}>
          <IncomeStatementTrendSkeletonLegend />
        </SkeletonOverContent>
      </div>
      <div className={TREND_PANEL}>
        <SkeletonTable unit={unit} />
      </div>
    </SkeletonSection>
  );
}
