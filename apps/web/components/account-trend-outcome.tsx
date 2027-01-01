import { type DrawnAccountTrendOutput } from '@repo/contracts';
import { negateMoney } from '@repo/core/money';
import { ArrowDownIcon, ArrowUpIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { type AccountTrendAnswer } from '../server/account-trend';
import { type Shown } from '../server/report-outcome';
import { AccountTrendChart } from './account-trend-chart';
import { formatAmount } from './amount';
import { ReportRefusalAlert } from './report-refusal-alert';
import { SkeletonBlock, SkeletonLine, SkeletonSection } from './skeleton';
import { ACCOUNT_TREND_CHART_FRAME, DANGER_TEXT, TREND_PANEL } from './text-classes';

const HEADINGS = {
  balance: 'accountTrend.dailyBalance',
  change: 'accountTrend.dailyChange',
  amount: 'accountTrend.dailyAmount',
} as const;

function Panel({ heading, children }: { readonly heading: string; readonly children: ReactNode }): ReactNode {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={`${TREND_PANEL} flex flex-col gap-2`}>
      <h2 id={titleId} className={`${typeClasses.label} text-text-muted`}>
        {heading}
      </h2>
      {children}
    </section>
  );
}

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

export function AccountTrendOutcome({ answer }: { readonly answer: Shown<AccountTrendAnswer> }): ReactNode {
  const t = useTranslations();
  if (answer.outcome === 'none') {
    return null;
  }
  if (answer.outcome === 'tooLarge') {
    return (
      <Panel heading={t(HEADINGS[answer.figure])}>
        <ReportRefusalAlert variant="accountTrend" outcome={answer.outcome} />
      </Panel>
    );
  }
  if (answer.outcome === 'rangeTooLong') {
    return (
      <Panel heading={t(HEADINGS[answer.figure])}>
        <p role="alert" className={DANGER_TEXT}>
          {t('accountTrend.rangeTooLong')}
        </p>
      </Panel>
    );
  }
  const heading = t(HEADINGS[answer.trend.figure]);
  return (
    <Panel heading={heading}>
      <AccountTrendChart label={heading} trend={answer.trend} />
      <Summary trend={answer.trend} />
    </Panel>
  );
}

export function AccountTrendSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('accountTrend.title') })}
      className={`${TREND_PANEL} flex flex-col gap-2`}
    >
      <div className="flex h-4 items-center">
        <SkeletonLine className="w-24" />
      </div>
      <SkeletonBlock className={ACCOUNT_TREND_CHART_FRAME} />
      <div className="flex h-5 items-center justify-center">
        <SkeletonLine className="w-32" />
      </div>
    </SkeletonSection>
  );
}
