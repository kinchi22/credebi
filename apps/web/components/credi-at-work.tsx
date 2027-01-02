import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import still from '../app/images/credi-loading-static.png';
import animation from '../app/images/credi-loading.webp';
import { Illustration } from './illustration';

export function FetchedCrediPicture(): ReactNode {
  return (
    <div hidden>
      <Illustration still={still} animation={animation} />
    </div>
  );
}

export function CrediAtWork(): ReactNode {
  const t = useTranslations();

  return (
    <>
      <div data-testid="loading-indicator" aria-hidden="true" className="loading-indicator h-30 w-43 shrink-0">
        <Illustration still={still} animation={animation} />
      </div>
      <p role="status" className="sr-only">
        {t('heldForm.loading')}
      </p>
    </>
  );
}
