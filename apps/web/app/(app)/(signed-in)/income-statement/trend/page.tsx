import { MONTH_RANGE_FIELDS, parseTrendUnitQuery, type SearchQuery } from '@repo/contracts';
import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { type ReactNode } from 'react';
import { IncomeStatementTrendColdVisit } from '../../../../../components/income-statement-trend-cold-visit';
import { IncomeStatementTrendForm } from '../../../../../components/income-statement-trend-form';
import { IncomeStatementTrendSkeleton } from '../../../../../components/income-statement-trend-outcome';
import { IncomeStatementTrendSection } from '../../../../../components/income-statement-trend-section';
import { LoadingSection } from '../../../../../components/loading-section';
import { PAGE_HEADING } from '../../../../../components/text-classes';
import { createContext } from '../../../../../server/context';
import { rangeOfQuery } from '../../../../../server/month-range';
import { INCOME_STATEMENT_TREND_PATH, pathWithQuery, signInPath } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { keepShownIncomeTrendSeries, showDefaultIncomeStatementTrendRange } from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('incomeStatementTrendPage.title') };
}

type IncomeStatementTrendPageProps = {
  readonly searchParams: Promise<SearchQuery>;
};

export default async function IncomeStatementTrendPage({
  searchParams,
}: IncomeStatementTrendPageProps): Promise<ReactNode> {
  const query = await searchParams;
  const t = await getTranslations();
  const heading = <h1 className={PAGE_HEADING}>{t('incomeStatementTrendPage.title')}</h1>;
  const caller = createCaller(await createContext());
  if (!(await caller.auth.signedIn())) {
    redirect(signInPath(pathWithQuery(INCOME_STATEMENT_TREND_PATH, query)));
  }
  const parsed = parseTrendUnitQuery(query);
  const unit = parsed.ok ? parsed.value : undefined;
  if (
    unit !== undefined &&
    query[MONTH_RANGE_FIELDS.from] === undefined &&
    query[MONTH_RANGE_FIELDS.to] === undefined
  ) {
    return (
      <>
        {heading}
        <IncomeStatementTrendColdVisit
          unit={unit}
          show={showDefaultIncomeStatementTrendRange}
          keep={keepShownIncomeTrendSeries}
        />
      </>
    );
  }

  const range = rangeOfQuery(query);

  return (
    <>
      {heading}
      <IncomeStatementTrendForm key={`${range.from ?? ''} ${range.to ?? ''}`} range={range} unit={unit} />
      <LoadingSection
        key={JSON.stringify(query)}
        name={t('incomeStatementTrendPage.title')}
        skeleton={<IncomeStatementTrendSkeleton unit={unit} />}
      >
        <IncomeStatementTrendSection query={query} keep={keepShownIncomeTrendSeries} />
      </LoadingSection>
    </>
  );
}
