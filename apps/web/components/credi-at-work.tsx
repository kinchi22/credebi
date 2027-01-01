import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import still from '../app/images/credi-loading-static.png';
import animation from '../app/images/credi-loading.webp';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function CrediPicture(): ReactNode {
  return (
    <picture>
      <source media={REDUCED_MOTION} srcSet={still.src} />
      <img src={animation.src} alt="" width={172} height={120} />
    </picture>
  );
}

export function FetchedCrediPicture(): ReactNode {
  return (
    <div hidden>
      <CrediPicture />
    </div>
  );
}

export function CrediAtWork(): ReactNode {
  const t = useTranslations();

  return (
    <>
      <div data-testid="loading-indicator" aria-hidden="true" className="loading-indicator h-30 w-43 shrink-0">
        <CrediPicture />
      </div>
      <p role="status" className="sr-only">
        {t('heldForm.loading')}
      </p>
    </>
  );
}
