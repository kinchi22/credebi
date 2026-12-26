'use client';

import { catchError, type ErrorInfo } from 'next/error';
import { useTranslations } from 'next-intl';
import { useState, useTransition, type ReactNode } from 'react';
import { LEGEND, SECONDARY_PENDABLE_BUTTON, SETTINGS_SECTION } from './control-classes';
import { PendingLabel } from './pending-label';
import { DANGER_TEXT } from './text-classes';

export type SectionFailureProps = { readonly name: string; readonly retry: () => void };

export function SectionFailure({ name, retry }: SectionFailureProps): ReactNode {
  const t = useTranslations();
  const [pending, startRetry] = useTransition();
  const [attempt, setAttempt] = useState(0);
  const loading = t('sectionState.loading', { section: name });
  return (
    <div className={`${SETTINGS_SECTION} items-start`}>
      <div key={attempt} role="alert" className="flex flex-col gap-2">
        <h3 className={LEGEND}>{name}</h3>
        <p className={DANGER_TEXT}>{t('sectionState.unavailable')}</p>
      </div>
      <button
        type="button"
        aria-disabled={pending}
        aria-label={pending ? loading : undefined}
        onClick={() => {
          if (pending) return;
          startRetry(() => {
            setAttempt((current) => current + 1);
            retry();
          });
        }}
        className={SECONDARY_PENDABLE_BUTTON}
      >
        <PendingLabel label={t('sectionState.tryAgain')} pending={pending} />
      </button>
      <span role="status" className="sr-only">
        {pending ? loading : ''}
      </span>
    </div>
  );
}

function SectionFailed({ name }: { readonly name: string }, { retry }: ErrorInfo): ReactNode {
  return <SectionFailure name={name} retry={retry} />;
}

export const SectionErrorBoundary = catchError(SectionFailed);
