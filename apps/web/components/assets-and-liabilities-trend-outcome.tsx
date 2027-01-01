import { useTranslations } from 'next-intl';
import { type AssetsAndLiabilitiesTrendOutput } from '@repo/contracts';
import { MOST_RANGE_MONTHS } from '@repo/core/entries';
import { type ReactNode } from 'react';
import { type AssetsAndLiabilitiesTrendAnswer } from '../server/assets-and-liabilities-trend';
import { type Shown } from '../server/report-outcome';
import { formatAmount } from './amount';
import { AssetsAndLiabilitiesTrendChart } from './assets-and-liabilities-trend-chart';
import { type ShownSeries } from './use-shown-series';
import { SkeletonBlock, SkeletonSection } from './skeleton';
import { DANGER_TEXT, MUTED_TEXT, TREND_CHART_FRAME, TREND_PANEL } from './text-classes';
import { useMonthLabel } from './use-month-label';

type TrendTableProps = {
  readonly months: AssetsAndLiabilitiesTrendOutput['months'];
};

function TrendTable({ months }: TrendTableProps): ReactNode {
  const t = useTranslations();
  const monthLabel = useMonthLabel();

  return (
    <table className="sr-only">
      <caption>{t('assetsAndLiabilitiesTrendPage.title')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('assetsAndLiabilitiesTrend.month')}</th>
          <th scope="col">{t('assetsAndLiabilities.totalAssets')}</th>
          <th scope="col">{t('assetsAndLiabilities.totalLiabilities')}</th>
          <th scope="col">{t('assetsAndLiabilities.netWorth')}</th>
        </tr>
      </thead>
      <tbody>
        {months.map(({ month, totalAssets, totalLiabilities, netWorth }) => (
          <tr key={month}>
            <th scope="row">{monthLabel(month)}</th>
            <td>{formatAmount(totalAssets)}</td>
            <td>{formatAmount(totalLiabilities)}</td>
            <td>{formatAmount(netWorth)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type AssetsAndLiabilitiesTrendOutcomeProps = {
  readonly answer: Shown<AssetsAndLiabilitiesTrendAnswer>;
  readonly lines: ShownSeries;
};

export function AssetsAndLiabilitiesTrendOutcome({ answer, lines }: AssetsAndLiabilitiesTrendOutcomeProps): ReactNode {
  const t = useTranslations('assetsAndLiabilitiesTrend');
  if (answer.outcome !== 'answered') {
    return (
      <p role="alert" className={DANGER_TEXT}>
        {answer.outcome === 'tooLarge' ? t('tooLarge') : t('refused', { most: String(MOST_RANGE_MONTHS) })}
      </p>
    );
  }
  if (!answer.shown.recorded) {
    return <p className={MUTED_TEXT}>{t('nothingRecorded')}</p>;
  }
  return (
    <section className={TREND_PANEL}>
      <AssetsAndLiabilitiesTrendChart months={answer.shown.months} lines={lines} />
      <TrendTable months={answer.shown.months} />
    </section>
  );
}

export function AssetsAndLiabilitiesTrendSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('assetsAndLiabilitiesTrendPage.title') })}
      className={TREND_PANEL}
    >
      <SkeletonBlock className={TREND_CHART_FRAME} />
    </SkeletonSection>
  );
}
