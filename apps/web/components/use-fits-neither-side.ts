import { useLayoutEffect, useState } from 'react';
import { fitsUnderOrAbove } from './anchor';

export function useFitsNeitherSide(popover: HTMLElement | null): boolean {
  const [fitsNeither, setFitsNeither] = useState(false);

  useLayoutEffect(() => {
    const anchor = popover?.parentElement;
    if (popover === null || anchor === null || anchor === undefined) {
      return;
    }
    let frame = 0;
    const follow = (): void => {
      const viewportHeight = document.documentElement.clientHeight;
      setFitsNeither(!fitsUnderOrAbove(anchor.getBoundingClientRect(), popover.offsetHeight, viewportHeight));
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [popover]);

  return fitsNeither;
}
