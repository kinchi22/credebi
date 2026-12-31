'use client';

import { type IncomeStatementTrendOutput, type TrendUnit } from '@repo/contracts';
import { defaultTrendRange, type MonthRange } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { useCallback, type ReactNode } from 'react';
import { type ChartedAnswer } from '../server/month-range';
import { IncomeStatementTrendForm } from './income-statement-trend-form';
import { IncomeStatementTrendOutcome, IncomeStatementTrendSkeleton } from './income-statement-trend-outcome';
import { RetryingColdVisit } from './retrying-cold-visit';
import { SectionFailure } from './section-error-boundary';
import { UNAVAILABLE, useDefaultAnswer } from './use-default-answer';
import { type KeepShownSeries } from './use-shown-series';

export type ShowDefaultIncomeStatementTrendRange = (
  range: MonthRange,
  unit: TrendUnit,
) => Promise<ChartedAnswer<IncomeStatementTrendOutput>>;

export type IncomeStatementTrendColdVisitProps = {
  readonly unit: TrendUnit;
  readonly show: ShowDefaultIncomeStatementTrendRange;
  readonly keep: KeepShownSeries;
};

type AttemptProps = IncomeStatementTrendColdVisitProps & { readonly retry: () => void };

function ColdVisitAttempt({ unit, show, keep, retry }: AttemptProps): ReactNode {
  const t = useTranslations();
  const ask = useCallback((range: MonthRange) => show(range, unit), [show, unit]);
  const { asked, todayKey, answer } = useDefaultAnswer(defaultTrendRange, ask);

  let report: ReactNode;
  if (answer === undefined) {
    report = <IncomeStatementTrendSkeleton unit={unit} />;
  } else if (answer === UNAVAILABLE || answer.answer.outcome === 'unavailable') {
    report = <SectionFailure name={t('incomeStatementTrendPage.title')} retry={retry} />;
  } else {
    report = <IncomeStatementTrendOutcome answer={answer.answer} series={{ shown: answer.shownSeriesIds, keep }} />;
  }

  return (
    <>
      <IncomeStatementTrendForm key={todayKey} range={asked ?? {}} unit={unit} />
      {report}
    </>
  );
}

export function IncomeStatementTrendColdVisit({ unit, show, keep }: IncomeStatementTrendColdVisitProps): ReactNode {
  return (
    <RetryingColdVisit>
      {(retry) => <ColdVisitAttempt unit={unit} show={show} keep={keep} retry={retry} />}
    </RetryingColdVisit>
  );
}
