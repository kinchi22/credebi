import { useState, type ReactNode } from 'react';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const ANY_MOTION = '(prefers-reduced-motion: no-preference)';

type PictureFile = { readonly src: string };

const atHalfItsPixels = ({ src }: PictureFile): string => `${src} 2x`;

type IllustrationProps = {
  readonly still: PictureFile;
  readonly animation: PictureFile;
  readonly className?: string;
};

export function Illustration({ still, animation, className = '' }: IllustrationProps): ReactNode {
  const [failed, setFailed] = useState(false);

  return (
    <picture className="contents">
      <source hidden media={REDUCED_MOTION} srcSet={atHalfItsPixels(still)} />
      <source hidden media={ANY_MOTION} srcSet={atHalfItsPixels(animation)} />
      <img
        alt=""
        className={failed ? 'hidden' : className}
        onError={() => {
          setFailed(true);
        }}
      />
    </picture>
  );
}
