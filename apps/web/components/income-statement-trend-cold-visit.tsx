'use client';

import { type IncomeStatementTrendOutput, type TrendUnit } from '@repo/contracts';
import { defaultTrendRange, type MonthRange } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { useCallback, type ReactNode } from 'react';
import { type MonthRangeAnswer } from '../server/month-range';
import { IncomeStatementTrendForm } from './income-statement-trend-form';
import { IncomeStatementTrendOutcome, IncomeStatementTrendSkeleton } from './income-statement-trend-outcome';
import { RetryingColdVisit } from './retrying-cold-visit';
import { SectionFailure } from './section-error-boundary';
import { UNAVAILABLE, useDefaultAnswer } from './use-default-answer';

export type ShowDefaultIncomeStatementTrendRange = (
  range: MonthRange,
  unit: TrendUnit,
) => Promise<MonthRangeAnswer<IncomeStatementTrendOutput>>;

export type IncomeStatementTrendColdVisitProps = {
  readonly unit: TrendUnit;
  readonly show: ShowDefaultIncomeStatementTrendRange;
};

type AttemptProps = IncomeStatementTrendColdVisitProps & { readonly retry: () => void };

function ColdVisitAttempt({ unit, show, retry }: AttemptProps): ReactNode {
  const t = useTranslations();
  const ask = useCallback((range: MonthRange) => show(range, unit), [show, unit]);
  const { asked, todayKey, answer } = useDefaultAnswer(defaultTrendRange, ask);

  let report: ReactNode;
  if (answer === undefined) {
    report = <IncomeStatementTrendSkeleton unit={unit} />;
  } else if (answer === UNAVAILABLE || answer.outcome === 'unavailable') {
    report = <SectionFailure name={t('incomeStatementTrendPage.title')} retry={retry} />;
  } else {
    report = <IncomeStatementTrendOutcome answer={answer} />;
  }

  return (
    <>
      <IncomeStatementTrendForm key={todayKey} range={asked ?? {}} unit={unit} />
      {report}
    </>
  );
}

export function IncomeStatementTrendColdVisit({ unit, show }: IncomeStatementTrendColdVisitProps): ReactNode {
  return (
    <RetryingColdVisit>{(retry) => <ColdVisitAttempt unit={unit} show={show} retry={retry} />}</RetryingColdVisit>
  );
}
