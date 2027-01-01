import { type DrawnAccountTrendOutput } from '@repo/contracts';
import { MOST_TREND_YEARS } from '@repo/core/entries';
import { negateMoney } from '@repo/core/money';
import { ArrowDownIcon, ArrowUpIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type AccountTrendAnswer } from '../server/account-trend';
import { type Shown } from '../server/report-outcome';
import { AccountTrendChart } from './account-trend-chart';
import { formatAmount } from './amount';
import { ReportRefusalAlert } from './report-refusal-alert';
import { SkeletonBlock, SkeletonLine, SkeletonSection } from './skeleton';
import { ACCOUNT_TREND_CHART_FRAME, DANGER_TEXT, TREND_PANEL } from './text-classes';

export const ACCOUNT_TREND_HEADINGS = {
  balance: 'accountTrend.dailyBalance',
  change: 'accountTrend.dailyChange',
  amount: 'accountTrend.dailyAmount',
} as const;

function Summary({ trend }: { readonly trend: DrawnAccountTrendOutput }): ReactNode {
  const t = useTranslations();
  const { change } = trend;
  const direction = change > 0 ? 'increase' : 'decrease';
  const Arrow = change > 0 ? ArrowUpIcon : ArrowDownIcon;
  const label = `${typeClasses['body-sm']} text-text-muted`;
  const figure = `${typeClasses.figure} text-text`;
  return (
    <p data-testid="account-trend-summary" className="flex flex-wrap items-center justify-center gap-x-6">
      <span className="flex items-center gap-2">
        <span className={label}>{t('accountTrend.netChange')}</span>
        {change === 0 ? null : (
          <span className="flex text-text-muted">
            <Arrow />
            <span className="sr-only">{t(`accountSheet.${direction}`)}</span>
          </span>
        )}
        <span className={figure}>{formatAmount(change < 0 ? negateMoney(change) : change)}</span>
      </span>
      {trend.figure === 'balance' ? (
        <span className="flex items-center gap-2">
          <span className={label}>{t('accountTrend.balance')}</span>
          <span className={figure}>{formatAmount(trend.balance)}</span>
        </span>
      ) : null}
    </p>
  );
}

export function AccountTrendBody({
  answer,
}: {
  readonly answer: Exclude<Shown<AccountTrendAnswer>, { readonly outcome: 'none' }>;
}): ReactNode {
  const t = useTranslations();
  if (answer.outcome === 'tooLarge') {
    return <ReportRefusalAlert variant="accountTrend" outcome={answer.outcome} />;
  }
  if (answer.outcome === 'rangeTooLong') {
    return (
      <p role="alert" className={DANGER_TEXT}>
        {t('accountTrend.rangeTooLong', { most: String(MOST_TREND_YEARS) })}
      </p>
    );
  }
  return (
    <>
      <AccountTrendChart label={t(ACCOUNT_TREND_HEADINGS[answer.trend.figure])} trend={answer.trend} />
      <Summary trend={answer.trend} />
    </>
  );
}

function ChartBlocks(): ReactNode {
  return (
    <>
      <SkeletonBlock className={ACCOUNT_TREND_CHART_FRAME} />
      <div className="flex h-5 items-center justify-center">
        <SkeletonLine className="w-32" />
      </div>
    </>
  );
}

export function AccountTrendBodySkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('accountTrend.title') })}
      className="flex flex-col gap-2 pt-2"
    >
      <ChartBlocks />
    </SkeletonSection>
  );
}

function HeadingBlock(): ReactNode {
  return (
    <div className="flex h-4 items-center">
      <SkeletonLine className="w-24" />
    </div>
  );
}

export function AccountTrendHeadingSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('accountTrend.title') })}
      className={TREND_PANEL}
    >
      <HeadingBlock />
    </SkeletonSection>
  );
}

export function AccountTrendSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('accountTrend.title') })}
      className={`${TREND_PANEL} flex flex-col gap-2`}
    >
      <HeadingBlock />
      <ChartBlocks />
    </SkeletonSection>
  );
}
