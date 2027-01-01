import { type AccountTrendOutput } from '@repo/contracts';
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
import { ACCOUNT_TREND_CHART_FRAME, TREND_PANEL } from './text-classes';

function Summary({ change }: { readonly change: NonNullable<AccountTrendOutput>['change'] }): ReactNode {
  const t = useTranslations();
  const direction = change > 0 ? 'increase' : 'decrease';
  const Arrow = change > 0 ? ArrowUpIcon : ArrowDownIcon;
  return (
    <p data-testid="account-trend-summary" className="flex items-center justify-center gap-2">
      <span className={`${typeClasses['body-sm']} text-text-muted`}>{t('accountTrend.netChange')}</span>
      {change === 0 ? null : (
        <span className="flex text-text-muted">
          <Arrow />
          <span className="sr-only">{t(`accountSheet.${direction}`)}</span>
        </span>
      )}
      <span className={`${typeClasses.figure} text-text`}>{formatAmount(change < 0 ? negateMoney(change) : change)}</span>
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
  const { accountType, days, change } = answer.trend;
  return (
    <>
      <AccountTrendChart label={t('accountTrend.dailyAmount')} accountType={accountType} days={days} />
      <Summary change={change} />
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
