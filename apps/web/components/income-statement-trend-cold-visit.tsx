'use client';

import { type IncomeStatementTrendOutput } from '@repo/contracts';
import { defaultTrendRange, type MonthRange } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type MonthRangeAnswer } from '../server/month-range';
import { IncomeStatementTrendForm } from './income-statement-trend-form';
import { IncomeStatementTrendOutcome, IncomeStatementTrendSkeleton } from './income-statement-trend-outcome';
import { RetryingColdVisit } from './retrying-cold-visit';
import { SectionFailure } from './section-error-boundary';
import { UNAVAILABLE, useDefaultAnswer } from './use-default-answer';

export type ShowDefaultIncomeStatementTrendRange = (
  range: MonthRange,
) => Promise<MonthRangeAnswer<IncomeStatementTrendOutput>>;

export type IncomeStatementTrendColdVisitProps = {
  readonly show: ShowDefaultIncomeStatementTrendRange;
};

type AttemptProps = IncomeStatementTrendColdVisitProps & { readonly retry: () => void };

function ColdVisitAttempt({ show, retry }: AttemptProps): ReactNode {
  const t = useTranslations();
  const { asked, todayKey, answer } = useDefaultAnswer(defaultTrendRange, show);

  let report: ReactNode;
  if (answer === undefined) {
    report = <IncomeStatementTrendSkeleton />;
  } else if (answer === UNAVAILABLE || answer.outcome === 'unavailable') {
    report = <SectionFailure name={t('incomeStatementTrendPage.title')} retry={retry} />;
  } else {
    report = <IncomeStatementTrendOutcome answer={answer} />;
  }

  return (
    <>
      <IncomeStatementTrendForm key={todayKey} range={asked ?? {}} />
      {report}
    </>
  );
}

export function IncomeStatementTrendColdVisit({ show }: IncomeStatementTrendColdVisitProps): ReactNode {
  return <RetryingColdVisit>{(retry) => <ColdVisitAttempt show={show} retry={retry} />}</RetryingColdVisit>;
}
