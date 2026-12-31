'use server';

import { INCOME_STATEMENT_TREND_CHART, type IncomeStatementTrendOutput } from '@repo/contracts';
import { refresh } from 'next/cache';
import { keepChartView } from '../../../../../server/chart-view';
import { createContext } from '../../../../../server/context';
import { answerDefaultMonthRange, type ChartedAnswer } from '../../../../../server/month-range';
import { INCOME_STATEMENT_TREND_PATH } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { withSectionFault } from '../../../../../server/section-fault-request';
import { orSignIn } from '../../../../../server/sign-in-redirect';

export async function showDefaultIncomeStatementTrendRange(
  range: unknown,
): Promise<ChartedAnswer<IncomeStatementTrendOutput>> {
  const caller = createCaller(await createContext());
  return withSectionFault('income-statement-trend.report', async () => {
    const [answer, { shownSeriesIds }] = await Promise.all([
      answerDefaultMonthRange(
        (asked) => orSignIn(caller.entries.incomeStatementTrend(asked), INCOME_STATEMENT_TREND_PATH),
        range,
      ),
      orSignIn(caller.charts.view({ chartId: INCOME_STATEMENT_TREND_CHART }), INCOME_STATEMENT_TREND_PATH),
    ]);
    return { answer, shownSeriesIds };
  });
}

export async function keepShownIncomeTrendSeries(shownSeriesIds: unknown): Promise<void> {
  const context = await createContext();
  const caller = createCaller(context);
  const kept = await keepChartView(
    (input) => caller.charts.changeView(input),
    context.container.logger,
    INCOME_STATEMENT_TREND_CHART,
    shownSeriesIds,
  );
  if (kept) {
    refresh();
  }
}
