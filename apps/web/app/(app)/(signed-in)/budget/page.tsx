import { BUDGET_FIELDS, type SearchQuery } from '@repo/contracts';
import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { type ReactNode } from 'react';
import { BudgetColdVisit } from '../../../../components/budget-cold-visit';
import { BudgetForm } from '../../../../components/budget-form';
import { BudgetSection } from '../../../../components/budget-section';
import { BudgetSkeleton } from '../../../../components/budget-skeleton';
import { LoadingSection } from '../../../../components/loading-section';
import { PAGE_HEADING } from '../../../../components/text-classes';
import { monthOfQuery } from '../../../../server/budget';
import { createContext } from '../../../../server/context';
import { BUDGET_PATH, pathWithQuery, signInPath } from '../../../../server/return-path';
import { createCaller } from '../../../../server/root-router';
import { keepCollapsed } from '../actions';
import { showDefaultMonth } from './actions';

export const dynamic = 'force-dynamic';

const PLAN_BUTTON = 'plan';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('budgetPage.title') };
}

type BudgetPageProps = {
  readonly searchParams: Promise<SearchQuery>;
};

export default async function BudgetPage({ searchParams }: BudgetPageProps): Promise<ReactNode> {
  const query = await searchParams;
  const t = await getTranslations();
  const heading = <h1 className={PAGE_HEADING}>{t('budgetPage.title')}</h1>;
  const caller = createCaller(await createContext());
  if (!(await caller.auth.signedIn())) {
    redirect(signInPath(pathWithQuery(BUDGET_PATH, query)));
  }

  if (query[BUDGET_FIELDS.month] === undefined) {
    return (
      <>
        {heading}
        <BudgetColdVisit show={showDefaultMonth} keep={keepCollapsed} />
      </>
    );
  }

  const month = monthOfQuery(query);

  return (
    <>
      {heading}
      <BudgetForm key={month ?? ''} month={month} />
      <LoadingSection
        key={JSON.stringify(query)}
        name={t('budgetPage.title')}
        skeleton={<BudgetSkeleton title={t('budgetPage.title')} buttons={PLAN_BUTTON} />}
      >
        <BudgetSection query={query} keep={keepCollapsed} />
      </LoadingSection>
    </>
  );
}
