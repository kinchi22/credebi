'use client';

import { catchError, type ErrorInfo } from 'next/error';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { BUTTON, LEGEND, SETTINGS_SECTION } from './control-classes';
import { DANGER_TEXT } from './text-classes';

export type SectionFailureProps = { readonly name: string; readonly retry: () => void };

export function SectionFailure({ name, retry }: SectionFailureProps): ReactNode {
  const t = useTranslations();
  return (
    <div role="alert" className={`${SETTINGS_SECTION} items-start`}>
      <h3 className={LEGEND}>{name}</h3>
      <p className={DANGER_TEXT}>{t('sectionState.unavailable')}</p>
      <button type="button" onClick={retry} className={BUTTON}>
        {t('sectionState.tryAgain')}
      </button>
    </div>
  );
}

type SectionFailedProps = { readonly name: string; readonly serverRender?: object | undefined };

type FailedSectionProps = SectionFailedProps & Pick<ErrorInfo, 'reset' | 'retry'>;

function FailedSection({ name, serverRender, reset, retry }: FailedSectionProps): ReactNode {
  const [failedRender] = useState(serverRender);

  useEffect(() => {
    if (serverRender !== failedRender) reset();
  }, [serverRender, failedRender, reset]);

  return <SectionFailure name={name} retry={retry} />;
}

function SectionFailed(props: SectionFailedProps, { reset, retry }: ErrorInfo): ReactNode {
  return <FailedSection {...props} reset={reset} retry={retry} />;
}

export const SectionErrorBoundary = catchError(SectionFailed);
