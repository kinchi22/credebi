'use client';

import { monthAfter, type MonthRange } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type BudgetAnswer } from '../server/budget';
import { BudgetForm } from './budget-form';
import { BudgetSkeleton, ONE_MONTH_VIEW } from './budget-skeleton';
import { BudgetOutcome } from './budget-tables';
import { RetryingColdVisit } from './retrying-cold-visit';
import { SectionFailure } from './section-error-boundary';
import { type KeepCollapsed } from './statement-group';
import { UNAVAILABLE, useDefaultAnswer } from './use-default-answer';

export type ShowDefaultPeriod = (range: MonthRange) => Promise<BudgetAnswer>;

export type BudgetColdVisitProps = {
  readonly show: ShowDefaultPeriod;
  readonly keep: KeepCollapsed;
};

type AttemptProps = BudgetColdVisitProps & { readonly retry: () => void };

const periodOfDay = (today: string): MonthRange => {
  const month = monthAfter(today, 0);
  return { from: month, to: month };
};

function ColdVisitAttempt({ show, keep, retry }: AttemptProps): ReactNode {
  const t = useTranslations();
  const { asked, todayKey, answer } = useDefaultAnswer(periodOfDay, show);

  let report: ReactNode;
  if (answer === undefined) {
    report = <BudgetSkeleton title={t('budgetPage.title')} view={ONE_MONTH_VIEW} />;
  } else if (answer === UNAVAILABLE || answer.outcome === 'unavailable') {
    report = <SectionFailure name={t('budgetPage.title')} retry={retry} />;
  } else {
    report = <BudgetOutcome answer={answer} keep={keep} />;
  }

  return (
    <>
      <BudgetForm key={todayKey} range={asked ?? {}} />
      {report}
    </>
  );
}

export function BudgetColdVisit({ show, keep }: BudgetColdVisitProps): ReactNode {
  return (
    <RetryingColdVisit>{(retry) => <ColdVisitAttempt show={show} keep={keep} retry={retry} />}</RetryingColdVisit>
  );
}
