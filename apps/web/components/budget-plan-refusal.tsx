import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type Unanswered } from '../server/report-outcome';
import { DANGER_TEXT } from './text-classes';

export function BudgetPlanRefusal({ outcome }: { readonly outcome: Unanswered }): ReactNode {
  const t = useTranslations('budget');
  return (
    <p role="alert" className={DANGER_TEXT}>
      {t(outcome === 'tooLarge' ? 'planTooLarge' : 'refused')}
    </p>
  );
}
