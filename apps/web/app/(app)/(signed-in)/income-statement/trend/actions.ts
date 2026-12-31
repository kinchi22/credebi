'use server';

import {
  INCOME_STATEMENT_TREND_CHART,
  TREND_UNIT_FIELD,
  trendUnitSchema,
  type IncomeStatementTrendOutput,
  type TrendUnit,
} from '@repo/contracts';
import { refresh } from 'next/cache';
import { keepChartView } from '../../../../../server/chart-view';
import { createContext } from '../../../../../server/context';
import { answerDefaultMonthRange, type ChartedAnswer } from '../../../../../server/month-range';
import { INCOME_STATEMENT_TREND_PATH, pathWithQuery } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { withSectionFault } from '../../../../../server/section-fault-request';
import { orSignIn } from '../../../../../server/sign-in-redirect';

const pathOf = (unit: TrendUnit): string =>
  unit === 'month'
    ? INCOME_STATEMENT_TREND_PATH
    : pathWithQuery(INCOME_STATEMENT_TREND_PATH, { [TREND_UNIT_FIELD]: unit });

async function chartedTrend(range: unknown, unit: TrendUnit): Promise<ChartedAnswer<IncomeStatementTrendOutput>> {
  const caller = createCaller(await createContext());
  const from = pathOf(unit);
  return withSectionFault('income-statement-trend.report', async () => {
    const [answer, { shownSeriesIds }] = await Promise.all([
      answerDefaultMonthRange(
        (months) => orSignIn(caller.entries.incomeStatementTrend({ ...months, unit }), from),
        range,
      ),
      orSignIn(caller.charts.view({ chartId: INCOME_STATEMENT_TREND_CHART }), from),
    ]);
    return { answer, shownSeriesIds };
  });
}

export async function showDefaultIncomeStatementTrendRange(
  range: unknown,
  unit: unknown,
): Promise<ChartedAnswer<IncomeStatementTrendOutput>> {
  const asked = trendUnitSchema.safeParse(unit);
  return asked.success
    ? chartedTrend(range, asked.data)
    : { answer: { outcome: 'refused', range: {} }, shownSeriesIds: [] };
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
