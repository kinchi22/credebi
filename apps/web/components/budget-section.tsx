import { type SearchQuery } from '@repo/contracts';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { answerBudget } from '../server/budget';
import { BUDGET_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { BUDGET_PAGE } from '../server/section-read';
import { readSection } from '../server/section-read-request';
import { readOfRequest } from '../server/signed-in-read-request';
import { BudgetOutcome } from './budget-tables';
import { MissedSection } from './kept-read';
import { type KeepCollapsed } from './statement-group';

export type BudgetSectionProps = {
  readonly query: SearchQuery;
  readonly keep: KeepCollapsed;
};

export async function BudgetSection({ query, keep }: BudgetSectionProps): Promise<ReactNode> {
  const path = pathWithQuery(BUDGET_PATH, query);
  const read = await readSection(BUDGET_PAGE, async () => {
    const answer = await withSectionFault('budget.report', () =>
      answerBudget((asked) => readOfRequest(path, (caller) => caller.budget.report(asked)), query),
    );
    if (answer.outcome === 'unavailable') {
      throw new Error('The budget could not be loaded.');
    }
    return answer;
  });
  if (read.outcome === 'missed') {
    const t = await getTranslations();
    return <MissedSection name={t('budgetPage.title')} />;
  }
  return <BudgetOutcome answer={read.data} keep={keep} />;
}
