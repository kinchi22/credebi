import { type SearchQuery } from '@repo/contracts';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { answerIncomeStatement } from '../server/income-statement';
import { INCOME_STATEMENT_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { INCOME_STATEMENT_PAGE } from '../server/section-read';
import { readSection } from '../server/section-read-request';
import { readOfRequest } from '../server/signed-in-read-request';
import { IncomeStatementOutcome } from './income-statement-tables';
import { MissedSection } from './kept-read';
import { type KeepCollapsed } from './statement-group';

export type IncomeStatementSectionProps = {
  readonly query: SearchQuery;
  readonly keep: KeepCollapsed;
};

export async function IncomeStatementSection({ query, keep }: IncomeStatementSectionProps): Promise<ReactNode> {
  const path = pathWithQuery(INCOME_STATEMENT_PATH, query);
  const read = await readSection(INCOME_STATEMENT_PAGE, async () => {
    const answer = await withSectionFault('income-statement.report', () =>
      answerIncomeStatement((period) => readOfRequest(path, (caller) => caller.entries.incomeStatement(period)), query),
    );
    if (answer.outcome === 'unavailable') {
      throw new Error('The income statement could not be loaded.');
    }
    return answer;
  });
  if (read.outcome === 'missed') {
    const t = await getTranslations();
    return <MissedSection name={t('incomeStatementPage.title')} />;
  }
  return <IncomeStatementOutcome answer={read.data} keep={keep} />;
}
