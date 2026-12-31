'use client';

import { type IncomeStatementTrendOutput } from '@repo/contracts';
import { defaultTrendRange, type MonthRange } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type ChartedAnswer } from '../server/month-range';
import { IncomeStatementTrendForm } from './income-statement-trend-form';
import { IncomeStatementTrendOutcome, IncomeStatementTrendSkeleton } from './income-statement-trend-outcome';
import { RetryingColdVisit } from './retrying-cold-visit';
import { SectionFailure } from './section-error-boundary';
import { UNAVAILABLE, useDefaultAnswer } from './use-default-answer';
import { type KeepShownSeries } from './use-shown-series';

export type ShowDefaultIncomeStatementTrendRange = (
  range: MonthRange,
) => Promise<ChartedAnswer<IncomeStatementTrendOutput>>;

export type IncomeStatementTrendColdVisitProps = {
  readonly show: ShowDefaultIncomeStatementTrendRange;
  readonly keep: KeepShownSeries;
};

type AttemptProps = IncomeStatementTrendColdVisitProps & { readonly retry: () => void };

function ColdVisitAttempt({ show, keep, retry }: AttemptProps): ReactNode {
  const t = useTranslations();
  const { asked, todayKey, answer } = useDefaultAnswer(defaultTrendRange, show);

  let report: ReactNode;
  if (answer === undefined) {
    report = <IncomeStatementTrendSkeleton />;
  } else if (answer === UNAVAILABLE || answer.answer.outcome === 'unavailable') {
    report = <SectionFailure name={t('incomeStatementTrendPage.title')} retry={retry} />;
  } else {
    report = <IncomeStatementTrendOutcome answer={answer.answer} series={{ shown: answer.shownSeriesIds, keep }} />;
  }

  return (
    <>
      <IncomeStatementTrendForm key={todayKey} range={asked ?? {}} />
      {report}
    </>
  );
}

export function IncomeStatementTrendColdVisit({ show, keep }: IncomeStatementTrendColdVisitProps): ReactNode {
  return <RetryingColdVisit>{(retry) => <ColdVisitAttempt show={show} keep={keep} retry={retry} />}</RetryingColdVisit>;
}
