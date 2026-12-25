import { ASSETS_AND_LIABILITIES_TREND_CHART, type SearchQuery } from '@repo/contracts';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { answerAssetsAndLiabilitiesTrend } from '../server/assets-and-liabilities-trend';
import { shownOrThrow } from '../server/report-outcome';
import { ASSETS_AND_LIABILITIES_TREND_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { ASSETS_AND_LIABILITIES_TREND_PAGE } from '../server/section-read';
import { readSection } from '../server/section-read-request';
import { readOfRequest } from '../server/signed-in-read-request';
import { type KeepShownLines } from './assets-and-liabilities-trend-chart';
import { AssetsAndLiabilitiesTrendOutcome } from './assets-and-liabilities-trend-outcome';
import { MissedSection } from './kept-read';

export type AssetsAndLiabilitiesTrendSectionProps = {
  readonly query: SearchQuery;
  readonly keep: KeepShownLines;
};

export async function AssetsAndLiabilitiesTrendSection({
  query,
  keep,
}: AssetsAndLiabilitiesTrendSectionProps): Promise<ReactNode> {
  const path = pathWithQuery(ASSETS_AND_LIABILITIES_TREND_PATH, query);
  const read = await readSection(ASSETS_AND_LIABILITIES_TREND_PAGE, async () => {
    const [answer, { shownSeriesIds }] = await withSectionFault('assets-and-liabilities-trend.chart', () =>
      Promise.all([
        answerAssetsAndLiabilitiesTrend(
          (range) => readOfRequest(path, (caller) => caller.entries.assetsAndLiabilitiesTrend(range)),
          query,
        ),
        readOfRequest(path, (caller) => caller.charts.view({ chartId: ASSETS_AND_LIABILITIES_TREND_CHART })),
      ]),
    );
    return { answer: shownOrThrow(answer, 'The assets and liabilities trend could not be loaded.'), shownSeriesIds };
  });
  if (read.outcome === 'missed') {
    const t = await getTranslations();
    return <MissedSection name={t('assetsAndLiabilitiesTrendPage.title')} />;
  }
  const { answer, shownSeriesIds } = read.data;
  return <AssetsAndLiabilitiesTrendOutcome answer={answer} lines={{ shown: shownSeriesIds, keep }} />;
}
