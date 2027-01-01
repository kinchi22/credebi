import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type Unanswered } from '../server/report-outcome';
import { reportRefusal, type Report } from './report-refusal';
import { DANGER_TEXT } from './text-classes';

export function ReportRefusalAlert({ variant, outcome }: { readonly variant: Report; readonly outcome: Unanswered }): ReactNode {
  const t = useTranslations();
  const refusal = reportRefusal(variant, outcome);
  return (
    <p role="alert" className={DANGER_TEXT}>
      {t(refusal.key, refusal.values)}
    </p>
  );
}
