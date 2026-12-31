'use server';

import { ASSETS_AND_LIABILITIES_TREND_CHART, type AssetsAndLiabilitiesTrendOutput } from '@repo/contracts';
import { refresh } from 'next/cache';
import { keepChartView } from '../../../../../server/chart-view';
import { createContext } from '../../../../../server/context';
import { answerDefaultMonthRange, type ChartedAnswer } from '../../../../../server/month-range';
import { ASSETS_AND_LIABILITIES_TREND_PATH } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { withSectionFault } from '../../../../../server/section-fault-request';
import { orSignIn } from '../../../../../server/sign-in-redirect';

export async function showDefaultTrendRange(range: unknown): Promise<ChartedAnswer<AssetsAndLiabilitiesTrendOutput>> {
  const caller = createCaller(await createContext());
  return withSectionFault('assets-and-liabilities-trend.chart', async () => {
    const [answer, { shownSeriesIds }] = await Promise.all([
      answerDefaultMonthRange(
        (asked) => orSignIn(caller.entries.assetsAndLiabilitiesTrend(asked), ASSETS_AND_LIABILITIES_TREND_PATH),
        range,
      ),
      orSignIn(
        caller.charts.view({ chartId: ASSETS_AND_LIABILITIES_TREND_CHART }),
        ASSETS_AND_LIABILITIES_TREND_PATH,
      ),
    ]);
    return { answer, shownSeriesIds };
  });
}

export async function keepShownTrendLines(shownSeriesIds: unknown): Promise<void> {
  const context = await createContext();
  const caller = createCaller(context);
  const kept = await keepChartView(
    (input) => caller.charts.changeView(input),
    context.container.logger,
    ASSETS_AND_LIABILITIES_TREND_CHART,
    shownSeriesIds,
  );
  if (kept) {
    refresh();
  }
}
