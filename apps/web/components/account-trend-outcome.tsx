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
import { trendSubject } from './account-trend-subject';
import { formatAmount } from './amount';
import { ReportRefusalAlert } from './report-refusal-alert';
import { SkeletonBlock, SkeletonLine, SkeletonSection } from './skeleton';
import { ACCOUNT_TREND_CHART_FRAME, DANGER_TEXT, TREND_PANEL } from './text-classes';

export const ACCOUNT_TREND_HEADINGS = {
  balance: 'accountTrend.dailyBalance',
  change: 'accountTrend.dailyChange',
  revenue: 'accountTrend.dailyRevenue',
  expense: 'accountTrend.dailyExpenses',
} as const;

const TOTAL_LABELS = {
  revenue: 'accountTrend.totalRevenue',
  expense: 'accountTrend.totalExpenses',
} as const;

const SUMMARY_LINE = 'flex flex-wrap items-center justify-center gap-x-6';

type RecognizedTrend = Extract<DrawnAccountTrendOutput, { figure: 'amount' }>;

const SUMMARY_LABEL = `${typeClasses['body-sm']} text-text-muted`;

const SUMMARY_FIGURE = `${typeClasses.figure} text-text`;

function TotalSummary({ trend }: { readonly trend: RecognizedTrend }): ReactNode {
  const t = useTranslations();
  return (
    <p data-testid="account-trend-summary" className={SUMMARY_LINE}>
      <span className="flex items-center gap-2">
        <span className={SUMMARY_LABEL}>{t(TOTAL_LABELS[trend.accountType])}</span>
        <span className={SUMMARY_FIGURE}>{formatAmount(trend.change)}</span>
      </span>
    </p>
  );
}

function ChangeSummary({ trend }: { readonly trend: Exclude<DrawnAccountTrendOutput, RecognizedTrend> }): ReactNode {
  const t = useTranslations();
  const { change } = trend;
  const direction = change > 0 ? 'increase' : 'decrease';
  const Arrow = change > 0 ? ArrowUpIcon : ArrowDownIcon;
  return (
    <p data-testid="account-trend-summary" className={SUMMARY_LINE}>
      <span className="flex items-center gap-2">
        <span className={SUMMARY_LABEL}>{t('accountTrend.netChange')}</span>
        {change === 0 ? null : (
          <span className="flex text-text-muted">
            <Arrow />
            <span className="sr-only">{t(`accountSheet.${direction}`)}</span>
          </span>
        )}
        <span className={SUMMARY_FIGURE}>{formatAmount(change < 0 ? negateMoney(change) : change)}</span>
      </span>
      {trend.figure === 'balance' ? (
        <span className="flex items-center gap-2">
          <span className={SUMMARY_LABEL}>{t('accountTrend.balance')}</span>
          <span className={SUMMARY_FIGURE}>{formatAmount(trend.balance)}</span>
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
      <AccountTrendChart label={t(ACCOUNT_TREND_HEADINGS[trendSubject(answer.trend)])} trend={answer.trend} />
      {answer.trend.figure === 'amount' ? (
        <TotalSummary trend={answer.trend} />
      ) : (
        <ChangeSummary trend={answer.trend} />
      )}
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
