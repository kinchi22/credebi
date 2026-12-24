import { type SearchQuery } from '@repo/contracts';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { answerBudgetPlan } from '../server/budget';
import { BUDGET_PLAN_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { BUDGET_PLAN_PAGE } from '../server/section-read';
import { readSection } from '../server/section-read-request';
import { readOfRequest } from '../server/signed-in-read-request';
import { BudgetPlanForm, type SaveBudgetAction } from './budget-plan-form';
import { MissedSection } from './kept-read';
import { DANGER_TEXT } from './text-classes';

export type BudgetPlanSectionProps = {
  readonly query: SearchQuery;
  readonly save: SaveBudgetAction;
};

export async function BudgetPlanSection({ query, save }: BudgetPlanSectionProps): Promise<ReactNode> {
  const path = pathWithQuery(BUDGET_PLAN_PATH, query);
  const read = await readSection(BUDGET_PLAN_PAGE, async () => {
    const answer = await withSectionFault('budget.plan', () =>
      answerBudgetPlan((asked) => readOfRequest(path, (caller) => caller.budget.plan(asked)), query),
    );
    if (answer.outcome === 'unavailable') {
      throw new Error('The budget plan could not be loaded.');
    }
    return answer;
  });
  const t = await getTranslations();
  if (read.outcome === 'missed') {
    return <MissedSection name={t('budgetPage.title')} />;
  }
  if (read.data.outcome !== 'answered') {
    return (
      <p role="alert" className={DANGER_TEXT}>
        {t('budget.refused')}
      </p>
    );
  }
  return <BudgetPlanForm key={read.data.month} month={read.data.month} plan={read.data.shown} save={save} />;
}
