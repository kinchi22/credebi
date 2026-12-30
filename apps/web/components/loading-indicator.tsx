import { LoaderIcon } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';

export function LoadingIndicator({ className = '' }: { readonly className?: string }): ReactNode {
  const t = useTranslations();

  return (
    <>
      <div
        data-testid="loading-indicator"
        aria-hidden="true"
        className={`loading-indicator absolute inset-0 flex items-center justify-center ${className}`}
      >
        <span className="animate-spin text-text motion-reduce:animate-none">
          <LoaderIcon />
        </span>
      </div>
      <p role="status" className="sr-only">
        {t('heldForm.loading')}
      </p>
    </>
  );
}
