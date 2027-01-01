import { type AccountTrendOutput } from '@repo/contracts';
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
import { ACCOUNT_TREND_CHART_FRAME, TREND_PANEL } from './text-classes';

function Panel({ children }: { readonly children: ReactNode }): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={`${TREND_PANEL} flex flex-col gap-2`}>
      <h2 id={titleId} className={`${typeClasses.label} text-text-muted`}>
        {t('accountTrend.dailyAmount')}
      </h2>
      {children}
    </section>
  );
}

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

export function AccountTrendOutcome({ answer }: { readonly answer: Shown<AccountTrendAnswer> }): ReactNode {
  const t = useTranslations();
  if (answer.outcome === 'none') {
    return null;
  }
  if (answer.outcome === 'tooLarge') {
    return (
      <Panel>
        <ReportRefusalAlert variant="accountTrend" outcome={answer.outcome} />
      </Panel>
    );
  }
  const { accountType, days, change } = answer.trend;
  return (
    <Panel>
      <AccountTrendChart label={t('accountTrend.dailyAmount')} accountType={accountType} days={days} />
      <Summary change={change} />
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
