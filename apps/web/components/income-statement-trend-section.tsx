import { INCOME_STATEMENT_TREND_CHART, parseTrendUnitQuery, type SearchQuery } from '@repo/contracts';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { answerMonthRange } from '../server/month-range';
import { shownOrThrow } from '../server/report-outcome';
import { INCOME_STATEMENT_TREND_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { readSection } from '../server/section-read-request';
import { readOfRequest } from '../server/signed-in-read-request';
import { IncomeStatementTrendOutcome, IncomeStatementTrendUnitRefusal } from './income-statement-trend-outcome';
import { MissedSection } from './kept-read';
import { type KeepShownSeries } from './use-shown-series';

export type IncomeStatementTrendSectionProps = {
  readonly query: SearchQuery;
  readonly keep: KeepShownSeries;
};

export async function IncomeStatementTrendSection({ query, keep }: IncomeStatementTrendSectionProps): Promise<ReactNode> {
  const unit = parseTrendUnitQuery(query);
  if (!unit.ok) {
    return <IncomeStatementTrendUnitRefusal />;
  }
  const path = pathWithQuery(INCOME_STATEMENT_TREND_PATH, query);
  const read = await readSection(INCOME_STATEMENT_TREND_PATH, async () => {
    const [answer, { shownSeriesIds }] = await withSectionFault('income-statement-trend.report', () =>
      Promise.all([
        answerMonthRange((range) => readOfRequest(path, (caller) => caller.entries.incomeStatementTrend({ ...range, unit: unit.value })), query),
        readOfRequest(path, (caller) => caller.charts.view({ chartId: INCOME_STATEMENT_TREND_CHART })),
      ]),
    );
    return { answer: shownOrThrow(answer, 'The income statement trend could not be loaded.'), shownSeriesIds };
  });
  if (read.outcome === 'missed') {
    const t = await getTranslations();
    return <MissedSection name={t('incomeStatementTrendPage.title')} />;
  }
  const { answer, shownSeriesIds } = read.data;
  return <IncomeStatementTrendOutcome answer={answer} series={{ shown: shownSeriesIds, keep }} />;
}
