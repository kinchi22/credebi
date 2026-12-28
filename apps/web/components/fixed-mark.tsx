'use client';

import { useTranslations } from 'next-intl';
import { AnchorIcon } from '@repo/ui';
import { type ReactNode } from 'react';

export function FixedIcon({ className = '' }: { readonly className?: string }): ReactNode {
  return (
    <span aria-hidden="true" data-testid="fixed-mark" className={`inline-flex shrink-0 text-text-muted ${className}`}>
      <AnchorIcon />
    </span>
  );
}

export function FixedIconAfterName(): ReactNode {
  return <FixedIcon className="ml-1 align-middle" />;
}

export function FixedMark(): ReactNode {
  const t = useTranslations();
  return (
    <>
      <FixedIconAfterName />
      <span className="sr-only"> {t('fixedMark.said')}</span>
    </>
  );
}
