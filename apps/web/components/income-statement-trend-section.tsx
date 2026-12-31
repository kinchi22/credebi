import { type SearchQuery } from '@repo/contracts';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { answerMonthRange } from '../server/month-range';
import { shownOrThrow } from '../server/report-outcome';
import { INCOME_STATEMENT_TREND_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { readSection } from '../server/section-read-request';
import { readOfRequest } from '../server/signed-in-read-request';
import { IncomeStatementTrendOutcome } from './income-statement-trend-outcome';
import { MissedSection } from './kept-read';

export type IncomeStatementTrendSectionProps = {
  readonly query: SearchQuery;
};

export async function IncomeStatementTrendSection({ query }: IncomeStatementTrendSectionProps): Promise<ReactNode> {
  const path = pathWithQuery(INCOME_STATEMENT_TREND_PATH, query);
  const read = await readSection(INCOME_STATEMENT_TREND_PATH, async () => {
    const answer = await withSectionFault('income-statement-trend.report', () =>
      answerMonthRange((range) => readOfRequest(path, (caller) => caller.entries.incomeStatementTrend(range)), query),
    );
    return shownOrThrow(answer, 'The income statement trend could not be loaded.');
  });
  if (read.outcome === 'missed') {
    const t = await getTranslations();
    return <MissedSection name={t('incomeStatementTrendPage.title')} />;
  }
  return <IncomeStatementTrendOutcome answer={read.data} />;
}
