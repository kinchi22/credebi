'use client';

import { monthAfter } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type BudgetAnswer } from '../server/budget';
import { BudgetForm } from './budget-form';
import { BudgetSkeleton } from './budget-skeleton';
import { BudgetOutcome } from './budget-tables';
import { RetryingColdVisit } from './retrying-cold-visit';
import { SectionFailure } from './section-error-boundary';
import { type KeepCollapsed } from './statement-group';
import { UNAVAILABLE, useDefaultAnswer } from './use-default-answer';

export type ShowDefaultMonth = (month: string) => Promise<BudgetAnswer>;

export type BudgetColdVisitProps = {
  readonly show: ShowDefaultMonth;
  readonly keep: KeepCollapsed;
};

type AttemptProps = BudgetColdVisitProps & { readonly retry: () => void };

const PLAN_BUTTON = 'plan';

const monthOfDay = (today: string): string => monthAfter(today, 0);

function ColdVisitAttempt({ show, keep, retry }: AttemptProps): ReactNode {
  const t = useTranslations();
  const { asked: month, todayKey, answer } = useDefaultAnswer(monthOfDay, show);

  let report: ReactNode;
  if (answer === undefined) {
    report = <BudgetSkeleton title={t('budgetPage.title')} buttons={PLAN_BUTTON} />;
  } else if (answer === UNAVAILABLE || answer.outcome === 'unavailable') {
    report = <SectionFailure name={t('budgetPage.title')} retry={retry} />;
  } else {
    report = <BudgetOutcome answer={answer} keep={keep} />;
  }

  return (
    <>
      <BudgetForm key={todayKey} month={month} />
      {report}
    </>
  );
}

export function BudgetColdVisit({ show, keep }: BudgetColdVisitProps): ReactNode {
  return (
    <RetryingColdVisit>{(retry) => <ColdVisitAttempt show={show} keep={keep} retry={retry} />}</RetryingColdVisit>
  );
}
