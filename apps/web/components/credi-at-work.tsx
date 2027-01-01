import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import still from '../app/images/credi-loading-static.png';
import animation from '../app/images/credi-loading.webp';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const STILL_AT_HALF_ITS_PIXELS = `${still.src} 2x`;
const ANIMATION_AT_HALF_ITS_PIXELS = `${animation.src} 2x`;

function CrediPicture(): ReactNode {
  return (
    <picture>
      <source media={REDUCED_MOTION} srcSet={STILL_AT_HALF_ITS_PIXELS} />
      <img srcSet={ANIMATION_AT_HALF_ITS_PIXELS} alt="" />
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
