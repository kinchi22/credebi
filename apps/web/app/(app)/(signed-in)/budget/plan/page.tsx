import { BUDGET_FIELDS, type SearchQuery } from '@repo/contracts';
import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { type ReactNode } from 'react';
import { BudgetPlanSection } from '../../../../../components/budget-plan-section';
import { BudgetSkeleton } from '../../../../../components/budget-skeleton';
import { LoadingSection } from '../../../../../components/loading-section';
import { PAGE_HEADING } from '../../../../../components/text-classes';
import { createContext } from '../../../../../server/context';
import { BUDGET_PATH, BUDGET_PLAN_PATH, pathWithQuery, signInPath } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { saveBudget } from './actions';

export const dynamic = 'force-dynamic';

const SAVE_BUTTONS = 'save';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('budgetPage.title') };
}

type BudgetPlanPageProps = {
  readonly searchParams: Promise<SearchQuery>;
};

export default async function BudgetPlanPage({ searchParams }: BudgetPlanPageProps): Promise<ReactNode> {
  const query = await searchParams;
  const t = await getTranslations();
  const caller = createCaller(await createContext());
  if (!(await caller.auth.signedIn())) {
    redirect(signInPath(pathWithQuery(BUDGET_PLAN_PATH, query)));
  }
  if (query[BUDGET_FIELDS.month] === undefined) {
    redirect(BUDGET_PATH);
  }

  return (
    <>
      <h1 className={PAGE_HEADING}>{t('budgetPage.title')}</h1>
      <LoadingSection
        key={JSON.stringify(query)}
        name={t('budgetPage.title')}
        skeleton={<BudgetSkeleton title={t('budgetPage.title')} buttons={SAVE_BUTTONS} />}
      >
        <BudgetPlanSection query={query} save={saveBudget} />
      </LoadingSection>
    </>
  );
}
